package com.medivet.rescue.event;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.medivet.rescue.model.MissionEventType;
import com.medivet.rescue.service.MissionNotification;

/**
 * Relaie les changements d'etat de mission vers le bus RabbitMQ, une fois la transaction validee
 * (scenario 19 : le veterinaire concerne recoit une notification pour une nouvelle mission ou un
 * changement de mission).
 *
 * <p>Les missions escaladees (RM05) n'ont pas d'intervenant et ne generent donc pas de
 * notification ici : l'escalade est destinee a l'administrateur, traitee ailleurs.</p>
 */
@Component
public class MissionEventBusBridge {

    static final String ROUTING_KEY = "rescue.mission";

    private final MedivetEventPublisher publisher;

    public MissionEventBusBridge(MedivetEventPublisher publisher) {
        this.publisher = publisher;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onMissionEvent(MissionNotification notification) {
        if (notification.intervenantId() == null) {
            return;
        }
        // L'occurredAt rend la cle unique meme en cas de reattributions successives (RM05)
        String eventId = "rescue.mission:" + notification.missionId() + ":" + notification.type()
            + ":" + notification.intervenantId() + ":" + notification.occurredAt().toEpochMilli();
        publisher.publish(ROUTING_KEY, new MedivetNotificationEvent(
            eventId,
            notification.intervenantId(),
            "MISSION_" + notification.type().name(),
            titre(notification.type()),
            notification.message(),
            null));
    }

    private static String titre(MissionEventType type) {
        return switch (type) {
            case PUBLISHED -> "Nouvelle mission de sauvetage";
            case ASSIGNED -> "Mission attribuée";
            case DECLINED -> "Mission déclinée";
            case REASSIGNED -> "Mission réattribuée";
            case ESCALATED -> "Mission escaladée";
            case IN_PROGRESS -> "Intervention démarrée";
            case COMPLETED -> "Sauvetage terminé";
        };
    }
}
