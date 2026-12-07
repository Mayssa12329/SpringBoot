package com.medivet.admin.service;

import java.time.Instant;
import java.util.List;

import com.medivet.admin.event.MedivetAuditEvent;
import com.medivet.admin.model.ServiceAuditEvent;
import com.medivet.admin.repository.ServiceAuditEventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** RM15 : enregistre les actions sensibles recues des services metier via le bus. */
@Service
public class ServiceAuditEventService {

    private static final int DETAILS_MAX = 1000;

    private final ServiceAuditEventRepository repository;

    public ServiceAuditEventService(ServiceAuditEventRepository repository) {
        this.repository = repository;
    }

    /**
     * Enregistre un evenement d'audit. Un evenement deja connu (meme {@code eventId}) est ignore :
     * la deduplication garantit qu'un rejeu du bus ne duplique pas l'historique (RM14).
     *
     * @return {@code true} si l'evenement a ete enregistre
     */
    @Transactional
    public boolean record(MedivetAuditEvent event) {
        if (event == null || isBlank(event.eventId())) {
            return false;
        }
        if (repository.existsByEventId(event.eventId())) {
            return false;
        }
        repository.save(new ServiceAuditEvent(
            event.eventId(),
            fallback(event.service(), "inconnu"),
            fallback(event.action(), "ACTION"),
            fallback(event.targetType(), "INCONNU"),
            event.targetId(),
            event.actorId(),
            event.actorEmail(),
            limit(event.details()),
            parseInstant(event.occurredAt()),
            Instant.now()));
        return true;
    }

    @Transactional(readOnly = true)
    public List<ServiceAuditEvent> latest() {
        return repository.findTop500ByOrderByOccurredAtDesc();
    }

    private static Instant parseInstant(String value) {
        if (isBlank(value)) {
            return Instant.now();
        }
        try {
            return Instant.parse(value);
        } catch (RuntimeException e) {
            return Instant.now();
        }
    }

    private static String limit(String details) {
        if (details == null) {
            return null;
        }
        return details.length() <= DETAILS_MAX ? details : details.substring(0, DETAILS_MAX);
    }

    private static String fallback(String value, String defaultValue) {
        return isBlank(value) ? defaultValue : value;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
