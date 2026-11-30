package com.medivet.admin.model;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Action sensible recue d'un service metier via le bus (RM15). Journal centralise en lecture seule
 * cote AdminService : la ligne est immuable une fois enregistree.
 */
@Entity
@Table(name = "service_audit_events", schema = "admin_schema")
public class ServiceAuditEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Cle de deduplication (RM14) : identifie l'evenement d'origine, unique. */
    @Column(name = "event_id", nullable = false, unique = true, length = 160)
    private String eventId;

    /** Service emetteur (ex. helpanimal-service). */
    @Column(nullable = false, length = 80)
    private String service;

    @Column(nullable = false, length = 80)
    private String action;

    @Column(name = "target_type", nullable = false, length = 80)
    private String targetType;

    @Column(name = "target_id")
    private Long targetId;

    @Column(name = "actor_id")
    private Long actorId;

    @Column(name = "actor_email", length = 255)
    private String actorEmail;

    @Column(length = 1000)
    private String details;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;

    protected ServiceAuditEvent() {
        // requis par JPA
    }

    public ServiceAuditEvent(String eventId, String service, String action, String targetType,
                             Long targetId, Long actorId, String actorEmail, String details,
                             Instant occurredAt, Instant recordedAt) {
        this.eventId = eventId;
        this.service = service;
        this.action = action;
        this.targetType = targetType;
        this.targetId = targetId;
        this.actorId = actorId;
        this.actorEmail = actorEmail;
        this.details = details;
        this.occurredAt = occurredAt;
        this.recordedAt = recordedAt;
    }

    public Long getId() { return id; }
    public String getEventId() { return eventId; }
    public String getService() { return service; }
    public String getAction() { return action; }
    public String getTargetType() { return targetType; }
    public Long getTargetId() { return targetId; }
    public Long getActorId() { return actorId; }
    public String getActorEmail() { return actorEmail; }
    public String getDetails() { return details; }
    public Instant getOccurredAt() { return occurredAt; }
    public Instant getRecordedAt() { return recordedAt; }
}
