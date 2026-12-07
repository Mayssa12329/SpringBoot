package com.medivet.vetbooking.event;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.medivet.vetbooking.enums.NotificationType;

/**
 * Relaie les {@link NotificationEvent} internes de VetBooking vers le bus RabbitMQ, une fois la
 * transaction validee (scenario 19) : le rendez-vous confirme, modifie ou annule, ainsi que les
 * propositions de creneau de la liste d'attente, sont transmis au NotificationService.
 */
@Component
public class NotificationEventBusBridge {

    static final String ROUTING_KEY = "vetbooking.notification";

    private final MedivetEventPublisher publisher;

    public NotificationEventBusBridge(MedivetEventPublisher publisher) {
        this.publisher = publisher;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onNotificationEvent(NotificationEvent event) {
        publisher.publish(ROUTING_KEY, new MedivetNotificationEvent(
            event.getIdempotencyKey(),
            event.getRecipientId(),
            event.getType().name(),
            titre(event.getType()),
            event.getMessage(),
            null));
    }

        private static String titre(NotificationType type) {
        return switch (type) {
            case APPOINTMENT_REQUESTED -> "Demande de rendez-vous";
            case APPOINTMENT_CONFIRMED -> "Rendez-vous confirm?";
            case APPOINTMENT_MODIFIED  -> "Rendez-vous modifi?";
            case APPOINTMENT_CANCELLED -> "Rendez-vous annulé";
            case APPOINTMENT_COMPLETED -> "Compte rendu de consultation disponible";
            case APPOINTMENT_REJECTED  -> "Demande refusée";
            case WAITING_LIST_OFFER    -> "Cr?neau disponible";
        };
    }
}