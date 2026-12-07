package com.medivet.notification.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "notification_events")
public class NotificationEventRecord {
    @Id
    @Column(name = "event_id", length = 160)
    private String eventId;

    @Column(name = "recipient_id", nullable = false)
    private Long recipientId;

    @Column(nullable = false, length = 50)
    private String type;

    @Column(nullable = false, length = 120)
    private String titre;

    @Column(nullable = false, length = 1000)
    private String message;

    @Column(length = 120)
    private String zone;

    @Column(nullable = false, length = 20)
    private String status;

    @Column(nullable = false)
    private int attempts;

    @Column(name = "last_error", length = 500)
    private String lastError;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "processed_at")
    private LocalDateTime processedAt;

    protected NotificationEventRecord() {}

    public NotificationEventRecord(String eventId, Long recipientId, String type, String titre,
                                    String message, String zone) {
        this.eventId = eventId;
        this.recipientId = recipientId;
        this.type = type;
        this.titre = titre;
        this.message = message;
        this.zone = zone;
        this.status = "PENDING";
        this.attempts = 0;
        this.createdAt = LocalDateTime.now();
    }

    public String getEventId() { return eventId; }
    public Long getRecipientId() { return recipientId; }
    public String getType() { return type; }
    public String getTitre() { return titre; }
    public String getMessage() { return message; }
    public String getZone() { return zone; }
    public String getStatus() { return status; }
    public int getAttempts() { return attempts; }
    public String getLastError() { return lastError; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getProcessedAt() { return processedAt; }

    public void markProcessed() {
        this.attempts++;
        this.status = "PROCESSED";
        this.processedAt = LocalDateTime.now();
        this.lastError = null;
    }

    public void markSkipped() {
        this.status = "SKIPPED";
        this.processedAt = LocalDateTime.now();
    }

    public void markAttemptFailed(String error) {
        this.attempts++;
        this.lastError = error == null ? "Erreur inconnue" : error.substring(0, Math.min(error.length(), 500));
        this.status = this.attempts >= 3 ? "FAILED" : "PENDING";
        if (this.attempts >= 3) {
            this.processedAt = LocalDateTime.now();
        }
    }
}
