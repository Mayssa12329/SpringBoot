package com.medivet.helpanimal.service;

import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.medivet.helpanimal.model.ReportStatus;
import com.medivet.rescue.grpc.MissionEvent;
import com.medivet.rescue.grpc.RescueCoordinationGrpc;
import com.medivet.rescue.grpc.WatchMissionsRequest;
import io.grpc.StatusRuntimeException;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Scenario 10 : suivi du sauvetage en temps reel.
 * HelpAnimal s'abonne au flux gRPC {@code WatchMissions} de RescueCoordinationService et met a
 * jour le statut local du signalement a chaque changement d'etat de la mission
 * (En cours -> EN_COURS, Terminee -> TERMINE).
 *
 * <p>Best-effort (RM13) : une interruption du flux n'affecte jamais le fonctionnement du service ;
 * la connexion est retentee automatiquement, et les evenements non pertinents sont ignores.</p>
 */
@Component
public class MissionStatusStreamConsumer {

    private static final Logger log = LoggerFactory.getLogger(MissionStatusStreamConsumer.class);
    private static final long RECONNECT_DELAY_MS = 5000L;

    private final RescueCoordinationGrpc.RescueCoordinationBlockingStub watchStub;
    private final ReportService reportService;
    private final ExecutorService executor = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "rescue-mission-watch");
        thread.setDaemon(true);
        return thread;
    });
    private volatile boolean running;

    public MissionStatusStreamConsumer(
            @Qualifier("rescueWatchStub") RescueCoordinationGrpc.RescueCoordinationBlockingStub watchStub,
            ReportService reportService) {
        this.watchStub = watchStub;
        this.reportService = reportService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        running = true;
        executor.submit(this::watchLoop);
        log.info("SC10 : abonnement au flux WatchMissions de RescueCoordinationService demarre");
    }

    @PreDestroy
    public void stop() {
        running = false;
        executor.shutdownNow();
    }

    private void watchLoop() {
        while (running) {
            try {
                Iterator<MissionEvent> events = watchStub.watchMissions(WatchMissionsRequest.newBuilder().build());
                while (running && events.hasNext()) {
                    handle(events.next());
                }
                // Flux termine proprement : le serveur a peut-etre redemarre, on se reconnecte.
                log.info("SC10 : flux WatchMissions termine, reconnexion");
            } catch (StatusRuntimeException e) {
                log.warn("SC10 : flux WatchMissions interrompu ({}), reconnexion dans {} ms",
                    e.getStatus().getCode(), RECONNECT_DELAY_MS);
            } catch (RuntimeException e) {
                log.warn("SC10 : erreur du flux WatchMissions, reconnexion dans {} ms", RECONNECT_DELAY_MS, e);
            }
            if (!running || !sleepBeforeReconnect()) {
                return;
            }
        }
    }

    private boolean sleepBeforeReconnect() {
        try {
            Thread.sleep(RECONNECT_DELAY_MS);
            return true;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    private void handle(MissionEvent event) {
        // SC10 : le flux ne reflete que les etats pilotes par RescueCoordination pendant l'intervention.
        // La transition QUALIFIE -> ATTRIBUE est pilotee localement par POST /accept (scenario 8, etape 10),
        // qui publie l'evenement HelpAnimal -> NotificationService : l'appliquer ici creerait une course
        // (l'acceptation echouerait en 409 sans emettre la notification).
        Long reportId = parseReportId(event.getReportId());
        if (reportId == null) {
            log.warn("SC10 : evenement {} sans report_id exploitable ('{}')", event.getType(), event.getReportId());
            return;
        }
        if (event.getType() == com.medivet.rescue.grpc.MissionEventType.EVENT_REASSIGNED) {
            try {
                boolean released = reportService.releaseOnTimeout(reportId,
                    "Réattribution automatique après expiration (mission " + event.getMissionId() + ")");
                if (released) {
                    log.info("SC10 : signalement {} remis à QUALIFIE suite à réattribution", reportId);
                }
            } catch (RuntimeException e) {
                log.warn("SC10 : impossible de libérer le signalement {} : {}", reportId, e.getMessage());
            }
            return;
        }
        ReportStatus target = switch (event.getType()) {
            case EVENT_IN_PROGRESS -> ReportStatus.EN_COURS;
            case EVENT_COMPLETED -> ReportStatus.TERMINE;
            default -> null;
        };
        if (target == null) {
            return;
        }
        try {
            boolean changed = reportService.applyMissionStatus(reportId, target,
                "SC10 : MAJ via RescueCoordination (" + event.getType() + ", mission " + event.getMissionId() + ")");
            if (changed) {
                log.info("SC10 : signalement {} -> {} (mission {})", reportId, target, event.getMissionId());
            }
        } catch (RuntimeException e) {
            log.warn("SC10 : impossible d'appliquer {} au signalement {} : {}", target, reportId, e.getMessage());
        }
    }

    /** Le contrat fixe {@code report_id} = identifiant numerique du signalement ; on tolere un prefixe. */
    private static Long parseReportId(String reportId) {
        if (reportId == null || reportId.isBlank()) {
            return null;
        }
        String digits = reportId.replaceAll("\\D+", "");
        if (digits.isEmpty()) {
            return null;
        }
        try {
            return Long.parseLong(digits);
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
