package com.medivet.gateway.controller;

import com.medivet.vetpharma.grpc.generated.AnnulerReservationRequest;
import com.medivet.vetpharma.grpc.generated.ConfirmerReservationRequest;
import com.medivet.vetpharma.grpc.generated.CreerProduitRequest;
import com.medivet.vetpharma.grpc.generated.CreerReservationRequest;
import com.medivet.vetpharma.grpc.generated.ListerPharmaciesRequest;
import com.medivet.vetpharma.grpc.generated.ListerProduitsRequest;
import com.medivet.vetpharma.grpc.generated.MettreAJourStockRequest;
import com.medivet.vetpharma.grpc.generated.ModifierProduitRequest;
import com.medivet.vetpharma.grpc.generated.ObtenirProduitRequest;
import com.medivet.vetpharma.grpc.generated.PharmacieResponse;
import com.medivet.vetpharma.grpc.generated.ProduitResponse;
import com.medivet.vetpharma.grpc.generated.RechercherProduitsRequest;
import com.medivet.vetpharma.grpc.generated.ReservationResponse;
import com.medivet.vetpharma.grpc.generated.StockResponse;
import com.medivet.vetpharma.grpc.generated.SuivreStocksRequest;
import com.medivet.vetpharma.grpc.generated.SupprimerProduitRequest;
import com.medivet.vetpharma.grpc.generated.VetPharmaServiceGrpc;
import com.medivet.vetpharma.grpc.generated.VerifierStockRequest;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.FluxSink;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;

/**
 * Surface REST du Gateway qui matérialise le flux réel <b>« API Gateway → VetPharmaService »</b>
 * en <b>gRPC</b> (et non plus un simple proxy REST).
 *
 * <p>Chaque endpoint traduit une requête HTTP en un appel gRPC :
 * <ul>
 *   <li>Unary : catalogue (US33/US35), pharmacies &amp; stock (US34/US36),
 *       réservations (US37/US38) ;</li>
 *   <li>Server Streaming : {@code SuivreStocks} exposé en <b>SSE</b> (Gap 2).</li>
 * </ul>
 *
 * <p>Le Gateway étant réactif (Spring Cloud Gateway / WebFlux), les appels gRPC bloquants
 * (stub blocking) sont exécutés sur {@link Schedulers#boundedElastic()} afin de ne jamais
 * bloquer les threads d'événements ; le flux streaming utilise le stub asynchrone.
 */
@RestController
@RequestMapping("/api/v1/vetpharma")
public class VetPharmaGatewayController {

    private final VetPharmaServiceGrpc.VetPharmaServiceBlockingStub blockingStub;
    private final VetPharmaServiceGrpc.VetPharmaServiceStub asyncStub;

    public VetPharmaGatewayController(
            VetPharmaServiceGrpc.VetPharmaServiceBlockingStub vetPharmaBlockingStub,
            VetPharmaServiceGrpc.VetPharmaServiceStub vetPharmaAsyncStub) {
        this.blockingStub = vetPharmaBlockingStub;
        this.asyncStub = vetPharmaAsyncStub;
    }

    // ══════════════════════════════════════════════════════════════════════
    //  US33 / US35 – Catalogue produits
    // ══════════════════════════════════════════════════════════════════════

    /** Liste (filtre catégorie optionnel) ou recherche (mot-clé) des produits. */
    @GetMapping("/produits")
    public Mono<List<ProduitDto>> listerProduits(
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "categorie", required = false) String categorie) {

        if (q != null && !q.isBlank()) {
            return gRpc(() -> blockingStub.rechercherProduits(
                            RechercherProduitsRequest.newBuilder()
                                    .setMotCle(q)
                                    .setCategorie(nz(categorie))
                                    .build()))
                    .map(r -> r.getProduitsList().stream().map(VetPharmaGatewayController::toProduit).toList());
        }
        return gRpc(() -> blockingStub.listerProduits(
                        ListerProduitsRequest.newBuilder().setCategorie(nz(categorie)).build()))
                .map(r -> r.getProduitsList().stream().map(VetPharmaGatewayController::toProduit).toList());
    }

    @GetMapping("/produits/{id}")
    public Mono<ProduitDto> obtenirProduit(@PathVariable long id) {
        return gRpc(() -> blockingStub.obtenirProduit(
                        ObtenirProduitRequest.newBuilder().setProduitId(id).build()))
                .map(VetPharmaGatewayController::toProduit);
    }

    @PostMapping("/produits")
    public Mono<ProduitDto> creerProduit(@RequestBody ProduitRequest body) {
        return gRpc(() -> blockingStub.creerProduit(
                        CreerProduitRequest.newBuilder()
                                .setNom(nz(body.nom()))
                                .setDescription(nz(body.description()))
                                .setCategorie(nz(body.categorie()))
                                .setUnite(nz(body.unite()))
                                .build()))
                .map(VetPharmaGatewayController::toProduit);
    }

    @PutMapping("/produits/{id}")
    public Mono<ProduitDto> modifierProduit(@PathVariable long id, @RequestBody ProduitRequest body) {
        return gRpc(() -> blockingStub.modifierProduit(
                        ModifierProduitRequest.newBuilder()
                                .setProduitId(id)
                                .setNom(nz(body.nom()))
                                .setDescription(nz(body.description()))
                                .setCategorie(nz(body.categorie()))
                                .setUnite(nz(body.unite()))
                                .build()))
                .map(VetPharmaGatewayController::toProduit);
    }

    @DeleteMapping("/produits/{id}")
    public Mono<Map<String, Object>> supprimerProduit(@PathVariable long id) {
        return gRpc(() -> blockingStub.supprimerProduit(
                        SupprimerProduitRequest.newBuilder().setProduitId(id).build()))
                .map(r -> Map.<String, Object>of("succes", r.getSucces(), "message", r.getMessage()));
    }

    // ══════════════════════════════════════════════════════════════════════
    //  US36 – Pharmacies & stock
    // ══════════════════════════════════════════════════════════════════════

    @GetMapping("/pharmacies")
    public Mono<List<PharmacieDto>> listerPharmacies(
            @RequestParam(name = "ville", required = false) String ville) {
        return gRpc(() -> blockingStub.listerPharmacies(
                        ListerPharmaciesRequest.newBuilder().setVille(nz(ville)).build()))
                .map(r -> r.getPharmaciesList().stream().map(VetPharmaGatewayController::toPharmacie).toList());
    }

    @GetMapping("/stock")
    public Mono<StockDto> verifierStock(
            @RequestParam("produitId") long produitId,
            @RequestParam("pharmacieId") long pharmacieId) {
        return gRpc(() -> blockingStub.verifierStock(
                        VerifierStockRequest.newBuilder()
                                .setProduitId(produitId)
                                .setPharmacieId(pharmacieId)
                                .build()))
                .map(VetPharmaGatewayController::toStock);
    }

    /** US34 – la pharmacie déclare une nouvelle quantité absolue. */
    @PutMapping("/stock")
    public Mono<StockDto> mettreAJourStock(@RequestBody UpdateStockRequest body) {
        return gRpc(() -> blockingStub.mettreAJourStock(
                        MettreAJourStockRequest.newBuilder()
                                .setProduitId(body.produitId())
                                .setPharmacieId(body.pharmacieId())
                                .setNouvelleQuantite(body.quantite())
                                .build()))
                .map(VetPharmaGatewayController::toStock);
    }

    // ══════════════════════════════════════════════════════════════════════
    //  Streaming serveur – SuivreStocks exposé en SSE (Gap 2)
    // ══════════════════════════════════════════════════════════════════════

    /**
     * Flux temps réel des niveaux de stock, poussé par VetPharmaService via gRPC
     * server-streaming puis relayé au navigateur en Server-Sent Events.
     *
     * @param pharmacieId 0 = toutes les pharmacies
     */
    @GetMapping(value = "/stocks/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<StockDto>> suivreStocks(
            @RequestParam(name = "pharmacieId", defaultValue = "0") long pharmacieId) {

        SuivreStocksRequest request = SuivreStocksRequest.newBuilder()
                .setPharmacieId(pharmacieId)
                .build();

        return Flux.<StockResponse>create(sink -> asyncStub.suivreStocks(request, new StreamObserver<>() {
                    @Override
                    public void onNext(StockResponse value) {
                        sink.next(value);
                    }

                    @Override
                    public void onError(Throwable t) {
                        sink.error(t);
                    }

                    @Override
                    public void onCompleted() {
                        sink.complete();
                    }
                }), FluxSink.OverflowStrategy.BUFFER)
                .map(stock -> ServerSentEvent.builder(toStock(stock)).event("stock").build());
    }

    // ══════════════════════════════════════════════════════════════════════
    //  US37 / US38 – Réservations temporaires
    // ══════════════════════════════════════════════════════════════════════

    @PostMapping("/reservations")
    public Mono<ReservationDto> creerReservation(@RequestBody ReservationRequest body) {
        return gRpc(() -> blockingStub.creerReservation(
                        CreerReservationRequest.newBuilder()
                                .setIdempotencyKey(nz(body.idempotencyKey()))
                                .setProduitId(body.produitId())
                                .setPharmacieId(body.pharmacieId())
                                .setQuantite(body.quantite())
                                .setPatientId(nz(body.patientId()))
                                .build()))
                .map(VetPharmaGatewayController::toReservation);
    }

    @PostMapping("/reservations/{id}/confirmer")
    public Mono<ReservationDto> confirmerReservation(@PathVariable long id) {
        return gRpc(() -> blockingStub.confirmerReservation(
                        ConfirmerReservationRequest.newBuilder().setReservationId(id).build()))
                .map(VetPharmaGatewayController::toReservation);
    }

    @PostMapping("/reservations/{id}/annuler")
    public Mono<ReservationDto> annulerReservation(@PathVariable long id) {
        return gRpc(() -> blockingStub.annulerReservation(
                        AnnulerReservationRequest.newBuilder().setReservationId(id).build()))
                .map(VetPharmaGatewayController::toReservation);
    }

    // ══════════════════════════════════════════════════════════════════════
    //  Helpers
    // ══════════════════════════════════════════════════════════════════════

    /** Exécute un appel gRPC bloquant hors des threads réactifs et traduit les statuts gRPC en HTTP. */
    private <T> Mono<T> gRpc(Callable<T> call) {
        return Mono.fromCallable(call)
                .subscribeOn(Schedulers.boundedElastic())
                .onErrorMap(StatusRuntimeException.class, VetPharmaGatewayController::toHttpStatus);
    }

    private static Throwable toHttpStatus(StatusRuntimeException e) {
        HttpStatus status = switch (e.getStatus().getCode()) {
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case INVALID_ARGUMENT -> HttpStatus.BAD_REQUEST;
            case ALREADY_EXISTS, FAILED_PRECONDITION -> HttpStatus.CONFLICT;
            case PERMISSION_DENIED -> HttpStatus.FORBIDDEN;
            case UNAUTHENTICATED -> HttpStatus.UNAUTHORIZED;
            case UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
            case DEADLINE_EXCEEDED -> HttpStatus.GATEWAY_TIMEOUT;
            default -> HttpStatus.INTERNAL_SERVER_ERROR;
        };
        String description = e.getStatus().getDescription() != null
                ? e.getStatus().getDescription()
                : Status.fromThrowable(e).getDescription();
        return new ResponseStatusException(status, description != null ? description : status.getReasonPhrase(), e);
    }

    private static String nz(String value) {
        return value != null ? value : "";
    }

    private static ProduitDto toProduit(ProduitResponse p) {
        return new ProduitDto(p.getProduitId(), p.getNom(), p.getDescription(), p.getCategorie(), p.getUnite());
    }

    private static PharmacieDto toPharmacie(PharmacieResponse ph) {
        return new PharmacieDto(ph.getPharmacieId(), ph.getNom(), ph.getAdresse(), ph.getVille(), ph.getTelephone());
    }

    private static StockDto toStock(StockResponse s) {
        return new StockDto(s.getStockId(), s.getProduitId(), s.getPharmacieId(), s.getQuantiteDispo(), s.getStatut());
    }

    private static ReservationDto toReservation(ReservationResponse r) {
        return new ReservationDto(r.getReservationId(), r.getIdempotencyKey(), r.getProduitId(),
                r.getPharmacieId(), r.getQuantite(), r.getStatut(), r.getExpirationAt());
    }

    // ── DTOs d'entrée ─────────────────────────────────────────────────────

    public record ProduitRequest(String nom, String description, String categorie, String unite) {
    }

    public record UpdateStockRequest(long produitId, long pharmacieId, int quantite) {
    }

    public record ReservationRequest(String idempotencyKey, long produitId, long pharmacieId,
                                     int quantite, String patientId) {
    }

    // ── DTOs de sortie ────────────────────────────────────────────────────

    public record ProduitDto(long produitId, String nom, String description, String categorie, String unite) {
    }

    public record PharmacieDto(long pharmacieId, String nom, String adresse, String ville, String telephone) {
    }

    public record StockDto(long stockId, long produitId, long pharmacieId, int quantiteDispo, String statut) {
    }

    public record ReservationDto(long reservationId, String idempotencyKey, long produitId, long pharmacieId,
                                 int quantite, String statut, String expirationAt) {
    }
}
