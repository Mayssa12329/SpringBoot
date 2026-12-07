package com.medivet.notification.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "notifications", indexes = @Index(name = "idx_notifications_recipient_read", columnList = "recipient_id, lu"))
public class Notification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "recipient_id", nullable = false)
    private Long recipientId;

    @Column(name = "event_id", nullable = false, unique = true, length = 160)
    private String eventId;

    @Column(nullable = false, length = 50)
    private String type;

    @Column(nullable = false, length = 120)
    private String titre;

    @Column(nullable = false, length = 1000)
    private String message;

    @Column(nullable = false)
    private boolean lu;

    @Column(name = "date_creation", nullable = false, updatable = false)
    private LocalDateTime dateCreation = LocalDateTime.now();

    @Column(name = "date_lecture")
    private LocalDateTime dateLecture;

    protected Notification() {}

    public Notification(Long recipientId, String eventId, String type, String titre, String message) {
        this.recipientId = recipientId;
        this.eventId = eventId;
        this.type = type;
        this.titre = titre;
        this.message = message;
        this.lu = false;
        this.dateCreation = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public Long getRecipientId() { return recipientId; }
    public String getEventId() { return eventId; }
    public String getType() { return type; }
    public String getTitre() { return titre; }
    public String getMessage() { return message; }
    public boolean isLu() { return lu; }
    public LocalDateTime getDateCreation() { return dateCreation; }
    public LocalDateTime getDateLecture() { return dateLecture; }

    public void markRead() {
        this.lu = true;
        this.dateLecture = LocalDateTime.now();
    }
}
