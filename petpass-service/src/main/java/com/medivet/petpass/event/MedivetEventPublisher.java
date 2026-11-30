package com.medivet.petpass.event;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Publie un evenement metier sur le bus RabbitMQ (scenario 4/19 : rappels de vaccination).
 *
 * <p>Envoi best-effort : une panne du bus ne fait jamais echouer l'acte medical (RM13/RM14).
 * Publication active uniquement si {@code medivet.events.enabled=true} (positionne par
 * docker-compose) ; sinon les evenements sont seulement journalises.</p>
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
        if (!enabled) {
            log.debug("Bus d'evenements desactive : evenement {} ({}) non publie", event.eventId(), routingKey);
            return;
        }
        RabbitTemplate rabbitTemplate = rabbitTemplateProvider.getIfAvailable();
        if (rabbitTemplate == null) {
            log.warn("RabbitTemplate indisponible : evenement {} non publie", event.eventId());
            return;
        }
        try {
            rabbitTemplate.convertAndSend(exchange, routingKey, objectMapper.writeValueAsString(event));
            log.debug("Evenement publie [{}] {}", routingKey, event.eventId());
        } catch (Exception e) {
            log.warn("Echec de publication de l'evenement {} ({}): {}", event.eventId(), routingKey, e.getMessage());
        }
    }
}
