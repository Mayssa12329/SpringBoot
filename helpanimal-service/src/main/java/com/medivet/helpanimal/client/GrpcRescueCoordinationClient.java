package com.medivet.helpanimal.client;

import com.medivet.rescue.grpc.AssignMissionRequest;
import com.medivet.rescue.grpc.AssignMissionResponse;
import com.medivet.rescue.grpc.DeclineMissionRequest;
import com.medivet.rescue.grpc.MissionReply;
import com.medivet.rescue.grpc.MissionStatus;
import com.medivet.rescue.grpc.PublishMissionRequest;
import com.medivet.rescue.grpc.RescueCoordinationGrpc;
import com.medivet.rescue.grpc.UpdateMissionStatusRequest;
import io.grpc.StatusRuntimeException;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Appels gRPC unaires vers RescueCoordinationService.
 * En cas d'echec (deadline depassee, service indisponible), l'appel ne propage pas
 * d'exception : il renvoie un resultat degrade et HelpAnimal conserve son fonctionnement (RM13).
 */
@Component
public class GrpcRescueCoordinationClient implements RescueCoordinationClient {

    private static final Logger log = LoggerFactory.getLogger(GrpcRescueCoordinationClient.class);

    private final RescueCoordinationGrpc.RescueCoordinationBlockingStub stub;
    private final long timeoutMs;

    public GrpcRescueCoordinationClient(
            @Qualifier("rescueBlockingStub") RescueCoordinationGrpc.RescueCoordinationBlockingStub stub,
            @Value("${rescue.grpc.timeout-ms:3000}") long timeoutMs) {
        this.stub = stub;
        this.timeoutMs = timeoutMs;
    }

    /**
     * RM13 : le deadline de 3 s est applique a chaque appel. Il ne peut pas etre fixe une fois
     * pour toutes sur le stub singleton, sinon il expirerait definitivement apres 3 s.
     */
    private RescueCoordinationGrpc.RescueCoordinationBlockingStub call() {
        return stub.withDeadlineAfter(timeoutMs, TimeUnit.MILLISECONDS);
    }

    @Override
    public String publierMission(long reportId, double latitude, double longitude, int severity, String species) {
        try {
            MissionReply reply = call().publishMission(PublishMissionRequest.newBuilder()
                .setReportId(Long.toString(reportId))
                .setLatitude(latitude)
                .setLongitude(longitude)
                .setSeverity(severity)
                .setSpecies(species == null ? "" : species)
                .build());
            return reply.getMissionId();
        } catch (StatusRuntimeException e) {
            log.warn("PublishMission a echoue pour le signalement {} : {}", reportId, e.getStatus());
            return null;
        }
    }

    @Override
    public Assignation assigner(long reportId, long intervenantId, double latitude, double longitude, int severity) {
        try {
            AssignMissionResponse response = call().assignMission(AssignMissionRequest.newBuilder()
                .setReportId(Long.toString(reportId))
                .setIntervenantId(Long.toString(intervenantId))
                .setLatitude(latitude)
                .setLongitude(longitude)
                .setSeverity(severity)
                .build());
            Resultat resultat = switch (response.getResult()) {
                case ASSIGNED -> Resultat.ATTRIBUEE;
                case ALREADY_ASSIGNED -> Resultat.DEJA_ATTRIBUEE;
                default -> Resultat.REFUSEE;
            };
            return new Assignation(resultat,
                response.getMissionId().isBlank() ? null : response.getMissionId(), response.getMessage());
        } catch (StatusRuntimeException e) {
            log.warn("AssignMission a echoue pour le signalement {} : {}", reportId, e.getStatus());
            return new Assignation(Resultat.INDISPONIBLE, null, e.getStatus().getDescription());
        }
    }

    @Override
    public void refuser(long reportId, long intervenantId, String raison) {
        try {
            call().declineMission(DeclineMissionRequest.newBuilder()
                .setReportId(Long.toString(reportId))
                .setIntervenantId(Long.toString(intervenantId))
                .setReason(raison == null ? "" : raison)
                .build());
        } catch (StatusRuntimeException e) {
            log.warn("DeclineMission a echoue pour le signalement {} : {}", reportId, e.getStatus());
        }
    }

    @Override
    public void mettreAJourStatut(long reportId, Long intervenantId, StatutMission statut) {
        try {
            call().updateMissionStatus(UpdateMissionStatusRequest.newBuilder()
                .setReportId(Long.toString(reportId))
                .setIntervenantId(intervenantId == null ? "" : Long.toString(intervenantId))
                .setStatus(statut == StatutMission.EN_COURS
                    ? MissionStatus.MISSION_IN_PROGRESS : MissionStatus.MISSION_COMPLETED)
                .build());
        } catch (StatusRuntimeException e) {
            log.warn("UpdateMissionStatus a echoue pour le signalement {} : {}", reportId, e.getStatus());
        }
    }
}
