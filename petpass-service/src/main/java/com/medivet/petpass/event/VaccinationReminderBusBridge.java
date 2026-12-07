package com.medivet.petpass.event;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Relaie le rappel de vaccination vers le bus RabbitMQ, une fois l'acte persiste (scenario 4).
 *
 * <p>La cle {@code VACCINATION_REMINDER:<vaccinationId>:<ownerId>} reste stable : un rejeu du meme
 * evenement ne genere qu'une seule notification (RM14).</p>
 */
@Component
public class VaccinationReminderBusBridge {

    static final String ROUTING_KEY = "petpass.vaccination.reminder";

    private final MedivetEventPublisher publisher;

    public VaccinationReminderBusBridge(MedivetEventPublisher publisher) {
        this.publisher = publisher;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onReminder(VaccinationReminderEvent event) {
        String eventId = "VACCINATION_REMINDER:" + event.vaccinationId() + ":" + event.ownerId();
        String message = "Rappel : la vaccination « " + event.vaccineName()
            + " » doit être renouvelée avant le " + event.nextDueDate() + ".";
        publisher.publish(ROUTING_KEY, new MedivetNotificationEvent(
            eventId,
            event.ownerId(),
            "VACCINATION_REMINDER",
            "Rappel de vaccination",
            message,
            null));
    }
}
