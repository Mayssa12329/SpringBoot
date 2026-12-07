package com.medivet.helpanimal.service;

import java.time.Clock;
import java.util.List;
import java.util.Locale;

import com.medivet.helpanimal.event.MedivetAuditEvent;
import com.medivet.helpanimal.event.MedivetEventPublisher;
import com.medivet.helpanimal.model.AuditLog;
import com.medivet.helpanimal.repository.AuditLogRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** RM15 : journalisation des actions sensibles, en local et sur le bus (audit centralise AdminService). */
@Service
public class AuditService {

    private static final String SERVICE = "helpanimal-service";

    public static final String TARGET_REPORT = "REPORT";
    public static final String ACTION_REPORT_HIDDEN = "REPORT_HIDDEN";
    public static final String ACTION_REPORT_REJECTED = "REPORT_REJECTED";

    private final AuditLogRepository auditLogRepository;
    private final MedivetEventPublisher eventPublisher;
    private final Clock clock;

    public AuditService(AuditLogRepository auditLogRepository, MedivetEventPublisher eventPublisher, Clock clock) {
        this.auditLogRepository = auditLogRepository;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
    }

    @Transactional
    public AuditLog log(String action, String targetType, Long targetId, Long actorId, String details) {
        AuditLog entry = auditLogRepository.save(
            new AuditLog(action, targetType, targetId, actorId, details, clock.instant()));
        publishToBus(entry);
        return entry;
    }

    /** RM15 : diffuse l'action sensible vers AdminService (best-effort, une panne du bus est sans effet). */
    private void publishToBus(AuditLog entry) {
        String eventId = "audit:" + SERVICE + ":" + entry.getAction() + ":" + entry.getTargetType()
            + ":" + entry.getTargetId() + ":" + entry.getActorId();
        eventPublisher.publishEvent("audit.helpanimal." + entry.getAction().toLowerCase(Locale.ROOT), eventId,
            new MedivetAuditEvent(eventId, SERVICE, entry.getAction(), entry.getTargetType(),
                entry.getTargetId(), entry.getActorId(), null, entry.getDetails(),
                entry.getCreatedAt().toString()));
    }

    @Transactional(readOnly = true)
    public List<AuditLog> findAll() {
        return auditLogRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional(readOnly = true)
    public List<AuditLog> findForReport(Long reportId) {
        return auditLogRepository.findByTargetTypeAndTargetIdOrderByCreatedAtAsc(TARGET_REPORT, reportId);
    }
}
