package com.medivet.notification.event;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.medivet.notification.dto.NotificationEventRequest;
import com.medivet.notification.service.NotificationDeliveryService;

/**
 * Consomme les evenements metier publies sur le bus RabbitMQ et les transforme en notifications.
 *
 * <p>La deduplication (RM14) est assuree par {@link NotificationDeliveryService} via l'eventId :
 * un meme evenement rejoue ne produit qu'une seule notification. Un message illisible est
 * journalise mais non rejoue en boucle.</p>
 *
 * Actif uniquement si {@code medivet.events.enabled=true}.
 */
@Component
@ConditionalOnProperty(name = "medivet.events.enabled", havingValue = "true")
public class MedivetEventsListener {

    private static final Logger log = LoggerFactory.getLogger(MedivetEventsListener.class);

    private final ObjectMapper objectMapper;
    private final NotificationDeliveryService deliveryService;

    public MedivetEventsListener(ObjectMapper objectMapper, NotificationDeliveryService deliveryService) {
        this.objectMapper = objectMapper;
        this.deliveryService = deliveryService;
    }

    @RabbitListener(queues = "${medivet.events.queue:notification.events}")
    public void onEvent(String payload) {
        MedivetNotificationEvent event;
        try {
            event = objectMapper.readValue(payload, MedivetNotificationEvent.class);
        } catch (Exception e) {
            log.warn("Evenement illisible ignore: {}", payload, e);
            return;
        }
        try {
            deliveryService.deliver(new NotificationEventRequest(
                event.eventId(), event.recipientId(), event.type(),
                event.titre(), event.message(), event.zone()));
        } catch (Exception e) {
            log.warn("Traitement de l'evenement {} impossible: {}", event.eventId(), e.getMessage());
        }
    }
}
