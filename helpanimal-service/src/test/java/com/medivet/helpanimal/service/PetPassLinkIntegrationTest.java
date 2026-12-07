package com.medivet.helpanimal.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.util.EnumSet;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

import javax.imageio.ImageIO;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medivet.helpanimal.model.ReportCategory;
import com.medivet.helpanimal.model.ReportStatus;
import com.medivet.helpanimal.repository.ReportRepository;
import com.medivet.helpanimal.security.CurrentUser;
import com.medivet.helpanimal.security.Role;
import com.medivet.helpanimal.dto.ReportCreateRequest;
import com.medivet.helpanimal.dto.StatusChangeRequest;
import com.medivet.helpanimal.support.FakeRescueCoordinationConfig;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Lien HelpAnimal -> PetPass par un vrai appel REST HTTP : a la fin d'un sauvetage,
 * l'animal et son acte medical sont transmis a PetPass, puis le lien est enregistre
 * sur le signalement.
 * <p>
 * PetPass est simule par un petit serveur HTTP autonome qui renvoie un veritable
 * corps JSON avec l'entete {@code Content-Type: application/json} (comme le ferait
 * le vrai microservice). Cela evite que la conversion cote client ne se rabatte sur
 * un type par defaut.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT)
@ActiveProfiles("test")
@Import(FakeRescueCoordinationConfig.class)
class PetPassLinkIntegrationTest {

    private static final int APP_PORT = freePort();
    private static final int PETPASS_PORT = freePort();
    private static final CurrentUser CITOYEN = new CurrentUser(501L, EnumSet.of(Role.UTILISATEUR));
    private static final CurrentUser INTERVENANT = new CurrentUser(502L, EnumSet.of(Role.VETERINAIRE));

    private static final ObjectMapper MAPPER = new ObjectMapper();
    /** Animaux recus par le faux PetPass, indexes par identifiant. */
    static final Map<Long, Map<String, Object>> ANIMALS = new ConcurrentHashMap<>();
    private static final AtomicLong SEQ = new AtomicLong(100);
    private static HttpServer petPassServer;

    @DynamicPropertySource
    static void petPassProperties(DynamicPropertyRegistry registry) {
        registry.add("server.port", () -> APP_PORT);
        registry.add("petpass.enabled", () -> "true");
        registry.add("petpass.base-url", () -> "http://localhost:" + PETPASS_PORT);
    }

    @BeforeAll
    static void startFakePetPass() throws IOException {
        petPassServer = HttpServer.create(new InetSocketAddress("localhost", PETPASS_PORT), 0);
        petPassServer.createContext("/api/v1/animals", PetPassLinkIntegrationTest::handle);
        petPassServer.start();
    }

    @AfterAll
    static void stopFakePetPass() {
        if (petPassServer != null) {
            petPassServer.stop(0);
        }
    }

    private static void handle(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        // Consomme le corps de la requete dans tous les cas.
        byte[] requestBody = exchange.getRequestBody().readAllBytes();
        try {
            if ("POST".equals(exchange.getRequestMethod())
                    && path.matches("/api/v1/animals/\\d+/medical-records")) {
                exchange.sendResponseHeaders(200, -1);
                return;
            }
            if ("POST".equals(exchange.getRequestMethod())
                    && path.matches("/api/v1/animals/\\d+/authorizations")) {
                exchange.sendResponseHeaders(201, -1);
                return;
            }
            if ("POST".equals(exchange.getRequestMethod()) && path.equals("/api/v1/animals")) {
                Map<String, Object> body = MAPPER.readValue(requestBody, new TypeReference<>() {});
                long id = SEQ.incrementAndGet();
                ANIMALS.put(id, body);
                byte[] response = MAPPER.writeValueAsBytes(Map.of("id", id));
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, response.length);
                try (OutputStream out = exchange.getResponseBody()) {
                    out.write(response);
                }
                return;
            }
            exchange.sendResponseHeaders(404, -1);
        } finally {
            exchange.close();
        }
    }

    @Autowired
    private ReportService reportService;

    @Autowired
    private AcceptMissionService acceptMissionService;

    @Autowired
    private ReportRepository reportRepository;

    @Test
    void sauvetageTermineEnregistreLAnimalDansPetPass() throws Exception {
        long id = reportService.create(request(), photo(), CITOYEN).id();
        reportService.changeStatus(id, new StatusChangeRequest(ReportStatus.QUALIFIE, "verifie"), INTERVENANT);
        acceptMissionService.accept(id, INTERVENANT);
        reportService.changeStatus(id, new StatusChangeRequest(ReportStatus.EN_COURS, null), INTERVENANT);
        reportService.changeStatus(id, new StatusChangeRequest(ReportStatus.TERMINE, null), INTERVENANT);

        Long animalId = waitForPetPassLink(id);
        assertThat(animalId).as("lien PetPass enregistre sur le signalement").isNotNull();

        Map<String, Object> animal = ANIMALS.get(animalId);
        assertThat(animal).isNotNull();
        // Le corps JSON est relu : les entiers arrivent en Integer, on compare la valeur numerique.
        assertThat(((Number) animal.get("ownerId")).longValue()).isEqualTo(INTERVENANT.id());
        assertThat(animal.get("species")).isEqualTo("renard");
        assertThat(animal.get("name")).isEqualTo("Animal secouru #" + id);
    }

    /** L'appel PetPass est asynchrone, apres la validation de la transaction. */
    private Long waitForPetPassLink(long reportId) throws InterruptedException {
        for (int i = 0; i < 50; i++) {
            Long animalId = reportRepository.findById(reportId).orElseThrow().getPetpassAnimalId();
            if (animalId != null) {
                return animalId;
            }
            Thread.sleep(100);
        }
        return null;
    }

    private static ReportCreateRequest request() {
        ReportCreateRequest request = new ReportCreateRequest();
        request.setSpecies("renard");
        request.setCategory(ReportCategory.BLESSE);
        request.setDescription("Renard blesse au bord de la route");
        request.setSeverity(4);
        request.setLatitude(-12.3456);
        request.setLongitude(45.6789);
        return request;
    }

    private static MockMultipartFile photo() throws IOException {
        BufferedImage image = new BufferedImage(20, 20, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return new MockMultipartFile("photo", "renard.png", "image/png", out.toByteArray());
    }

    private static int freePort() {
        try (ServerSocket socket = new ServerSocket(0)) {
            return socket.getLocalPort();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
