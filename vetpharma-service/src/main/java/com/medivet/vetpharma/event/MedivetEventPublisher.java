package com.medivet.vetpharma.event;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class MedivetEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(MedivetEventPublisher.class);

    private final ObjectProvider<RabbitTemplate> rabbitTemplateProvider;
    private final ObjectMapper objectMapper;
    private final boolean enabled;
    private final String exchange;

    public MedivetEventPublisher(
            ObjectProvider<RabbitTemplate> rabbitTemplateProvider,
            ObjectMapper objectMapper,
            @Value("${medivet.events.enabled:false}") boolean enabled,
            @Value("${medivet.events.exchange:medivet.events}") String exchange) {
        this.rabbitTemplateProvider = rabbitTemplateProvider;
        this.objectMapper = objectMapper;
        this.enabled = enabled;
        this.exchange = exchange;
    }

    public void publish(String routingKey, MedivetNotificationEvent event) {
        if (!enabled || event.recipientId() == null) {
            return;
        }
        RabbitTemplate rabbitTemplate = rabbitTemplateProvider.getIfAvailable();
        if (rabbitTemplate == null) {
            return;
        }
        try {
            rabbitTemplate.convertAndSend(exchange, routingKey, objectMapper.writeValueAsString(event));
            log.debug("Événement publié [{}] {}", routingKey, event.eventId());
        } catch (Exception e) {
            log.warn("Échec publication événement {} ({}): {}", event.eventId(), routingKey, e.getMessage());
        }
    }
}
