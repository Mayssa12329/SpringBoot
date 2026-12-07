package com.medivet.admin.event;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.medivet.admin.service.ServiceAuditEventService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Consomme les evenements d'audit publies par les services metier sur le bus et les centralise
 * dans AdminService (RM15). Un message illisible est journalise mais non rejoue en boucle.
 *
 * <p>Actif uniquement si {@code medivet.events.enabled=true}.</p>
 */
@Component
@ConditionalOnProperty(name = "medivet.events.enabled", havingValue = "true")
public class ServiceAuditEventsListener {

    private static final Logger log = LoggerFactory.getLogger(ServiceAuditEventsListener.class);

    private final ObjectMapper objectMapper;
    private final ServiceAuditEventService auditService;

    public ServiceAuditEventsListener(ObjectMapper objectMapper, ServiceAuditEventService auditService) {
        this.objectMapper = objectMapper;
        this.auditService = auditService;
    }

    @RabbitListener(queues = "${medivet.events.audit-queue:admin.audit.events}")
    public void onAudit(String payload) {
        MedivetAuditEvent event;
        try {
            event = objectMapper.readValue(payload, MedivetAuditEvent.class);
        } catch (Exception e) {
            log.warn("Evenement d'audit illisible ignore: {}", payload, e);
            return;
        }
        try {
            if (!auditService.record(event)) {
                log.debug("Evenement d'audit {} ignore (deja enregistre ou invalide)", event.eventId());
            }
        } catch (Exception e) {
            log.warn("Enregistrement de l'audit {} impossible: {}", event.eventId(), e.getMessage());
        }
    }
}
