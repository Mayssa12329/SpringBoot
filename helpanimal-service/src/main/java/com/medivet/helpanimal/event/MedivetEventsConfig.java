package com.medivet.helpanimal.event;

import org.springframework.amqp.core.TopicExchange;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Declare l'echange topic partage "medivet.events" (bus d'evenements mediVet).
 * Actif uniquement si {@code medivet.events.enabled=true}.
 */
@Configuration
@ConditionalOnProperty(name = "medivet.events.enabled", havingValue = "true")
public class MedivetEventsConfig {

    @Bean
    public TopicExchange medivetEventsExchange(@Value("${medivet.events.exchange:medivet.events}") String exchange) {
        return new TopicExchange(exchange, true, false);
    }
}
