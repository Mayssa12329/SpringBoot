package com.medivet.admin.event;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Declare la file d'audit centralise (RM15) sur l'echange topic partage "medivet.events".
 *
 * <p>La file ne recoit que les evenements d'audit (routage {@code audit.#}), possede une file de
 * rebut (DLQ) et n'est active que si {@code medivet.events.enabled=true}.</p>
 */
@Configuration
@ConditionalOnProperty(name = "medivet.events.enabled", havingValue = "true")
public class MedivetAuditEventsConfig {

    @Bean
    public TopicExchange medivetEventsExchange(@Value("${medivet.events.exchange:medivet.events}") String exchange) {
        return new TopicExchange(exchange, true, false);
    }

    @Bean
    public Queue serviceAuditQueue(@Value("${medivet.events.audit-queue:admin.audit.events}") String queue) {
        return QueueBuilder.durable(queue)
            .withArgument("x-dead-letter-exchange", "")
            .withArgument("x-dead-letter-routing-key", queue + ".dlq")
            .build();
    }

    @Bean
    public Queue serviceAuditDlq(@Value("${medivet.events.audit-queue:admin.audit.events}") String queue) {
        return QueueBuilder.durable(queue + ".dlq").build();
    }

    @Bean
    public Binding serviceAuditBinding(Queue serviceAuditQueue, TopicExchange medivetEventsExchange) {
        return BindingBuilder.bind(serviceAuditQueue).to(medivetEventsExchange).with("audit.#");
    }
}
