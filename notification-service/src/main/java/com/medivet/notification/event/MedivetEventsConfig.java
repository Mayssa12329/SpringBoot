package com.medivet.notification.event;

import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Declarables;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Declare l'echange topic "medivet.events", la file "notification.events" et leur liaison.
 *
 * <p>La file est durable et possede une file de rebut (DLQ) pour les messages non traitables.
 * Actif uniquement si {@code medivet.events.enabled=true}.</p>
 */
@Configuration
@ConditionalOnProperty(name = "medivet.events.enabled", havingValue = "true")
public class MedivetEventsConfig {

    @Bean
    public TopicExchange medivetEventsExchange(@Value("${medivet.events.exchange:medivet.events}") String exchange) {
        return new TopicExchange(exchange, true, false);
    }

    @Bean
    public Queue notificationEventsQueue(@Value("${medivet.events.queue:notification.events}") String queue) {
        return QueueBuilder.durable(queue)
            .withArgument("x-dead-letter-exchange", "")
            .withArgument("x-dead-letter-routing-key", queue + ".dlq")
            .build();
    }

    @Bean
    public Queue notificationEventsDlq(@Value("${medivet.events.queue:notification.events}") String queue) {
        return QueueBuilder.durable(queue + ".dlq").build();
    }

    /**
     * NotificationService ne consomme que les evenements metier des services (un theme par service).
     * Le joker "audit.#" est volontairement exclu : ces messages sont destines a l'audit centralise
     * d'AdminService (RM15), pas aux notifications.
     */
    @Bean
    public Declarables notificationEventsBindings(Queue notificationEventsQueue,
                                                  TopicExchange medivetEventsExchange) {
        return new Declarables(
            BindingBuilder.bind(notificationEventsQueue).to(medivetEventsExchange).with("adoptanimal.#"),
            BindingBuilder.bind(notificationEventsQueue).to(medivetEventsExchange).with("helpanimal.#"),
            BindingBuilder.bind(notificationEventsQueue).to(medivetEventsExchange).with("petpass.#"),
            BindingBuilder.bind(notificationEventsQueue).to(medivetEventsExchange).with("vetbooking.#"),
            BindingBuilder.bind(notificationEventsQueue).to(medivetEventsExchange).with("rescue.#"),
            BindingBuilder.bind(notificationEventsQueue).to(medivetEventsExchange).with("vetpharma.#"));
    }
}
