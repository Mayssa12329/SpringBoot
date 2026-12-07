package com.medivet.adoptanimal.client;

import com.medivet.adoptanimal.event.MedivetEventPublisher;
import com.medivet.adoptanimal.event.MedivetNotificationEvent;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Émet un événement de notification sur le bus RabbitMQ sans jamais bloquer ni faire échouer
 * l'appelant (RM13/RM14, scenario 19). L'eventId sert de clé de déduplication côté NotificationService.
 *
 * <p>La publication est best-effort : si le bus est désactivé ou indisponible, l'opération métier
 * n'en est pas affectée.</p>
 */
@Slf4j
@Component
public class NotificationClient {

    private static final String ROUTING_KEY = "adoptanimal.notification";
    private static final String TITRE = "Mise à jour de votre annonce";

    private final MedivetEventPublisher publisher;

    public NotificationClient(MedivetEventPublisher publisher) {
        this.publisher = publisher;
    }

    public void notifier(String type, Long entiteId, Long destinataireId, String message) {
        String eventId = type + ":" + entiteId + ":" + destinataireId;
        log.info("EVENT type={} eventId={} destinataire={} message={}", type, eventId, destinataireId, message);
        publisher.publish(ROUTING_KEY, new MedivetNotificationEvent(
                eventId, destinataireId, type, TITRE, message, null));
    }
}
