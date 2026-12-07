package com.medivet.admin.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "admin_audit_logs", indexes = {
        @Index(name = "idx_admin_audit_created", columnList = "created_at"),
        @Index(name = "idx_admin_audit_actor", columnList = "actor_id")
})
public class AdminAuditLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String action;

    @Column(name = "target_type", nullable = false, length = 80)
    private String targetType;

    @Column(name = "target_id")
    private Long targetId;

    @Column(name = "actor_id", nullable = false)
    private Long actorId;

    @Column(name = "actor_email", nullable = false, length = 255)
    private String actorEmail;

    @Column(nullable = false, length = 20)
    private String outcome;

    @Column(length = 1000)
    private String details;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected AdminAuditLog() {
    }

    public AdminAuditLog(String action, String targetType, Long targetId,
                         Long actorId, String actorEmail, String details) {
        this.action = action;
        this.targetType = targetType;
        this.targetId = targetId;
        this.actorId = actorId;
        this.actorEmail = actorEmail;
        this.outcome = "STARTED";
        this.details = details;
    }

    public Long getId() { return id; }
    public String getAction() { return action; }
    public String getTargetType() { return targetType; }
    public Long getTargetId() { return targetId; }
    public Long getActorId() { return actorId; }
    public String getActorEmail() { return actorEmail; }
    public String getOutcome() { return outcome; }
    public String getDetails() { return details; }
    public Instant getCreatedAt() { return createdAt; }

    public void complete(String outcome, String details) {
        this.outcome = outcome;
        this.details = details == null ? null : details.substring(0, Math.min(details.length(), 1000));
    }
}
