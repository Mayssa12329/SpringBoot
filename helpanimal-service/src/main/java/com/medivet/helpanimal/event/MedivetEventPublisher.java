package com.medivet.helpanimal.event;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Publie un evenement metier sur le bus RabbitMQ (scenario 19).
 *
 * <p>L'envoi est best-effort : une panne du bus ne fait jamais echouer l'operation metier locale
 * (RM13/RM14). Le message est envoye en JSON brut (String) pour eviter toute dependance de type
 * entre services.</p>
 *
 * <p>La publication n'a lieu que si {@code medivet.events.enabled=true} (positionne par
 * docker-compose). Sinon les evenements sont seulement journalises, ce qui permet de lancer le
 * service et ses tests sans broker.</p>
 */
@Component
public class MedivetEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(MedivetEventPublisher.class);

    private final ObjectProvider<RabbitTemplate> rabbitTemplateProvider;
    private final ObjectMapper objectMapper;
    private final boolean enabled;
    private final String exchange;

    public MedivetEventPublisher(ObjectProvider<RabbitTemplate> rabbitTemplateProvider,
                                 ObjectMapper objectMapper,
                                 @Value("${medivet.events.enabled:false}") boolean enabled,
                                 @Value("${medivet.events.exchange:medivet.events}") String exchange) {
        this.rabbitTemplateProvider = rabbitTemplateProvider;
        this.objectMapper = objectMapper;
        this.enabled = enabled;
        this.exchange = exchange;
    }

    public void publish(String routingKey, MedivetNotificationEvent event) {
        publishEvent(routingKey, event.eventId(), event);
    }

    /**
     * Publie un message arbitraire (ex. evenement d'audit RM15) sur le bus, serialise en JSON.
     * Meme politique best-effort : la publication ne fait jamais echouer l'operation metier.
     */
    public void publishEvent(String routingKey, String eventId, Object payload) {
        if (!enabled) {
            log.debug("Bus d'evenements desactive : evenement {} ({}) non publie", eventId, routingKey);
            return;
        }
        RabbitTemplate rabbitTemplate = rabbitTemplateProvider.getIfAvailable();
        if (rabbitTemplate == null) {
            log.warn("RabbitTemplate indisponible : evenement {} non publie", eventId);
            return;
        }
        try {
            rabbitTemplate.convertAndSend(exchange, routingKey, objectMapper.writeValueAsString(payload));
            log.debug("Evenement publie [{}] {}", routingKey, eventId);
        } catch (Exception e) {
            log.warn("Echec de publication de l'evenement {} ({}): {}", eventId, routingKey, e.getMessage());
        }
    }
}
