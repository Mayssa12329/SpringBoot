package com.medivet.notification.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "notification_preferences")
public class NotificationPreference {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "recipient_id", nullable = false, unique = true)
    private Long recipientId;

    @Column(name = "in_app_enabled", nullable = false)
    private boolean inAppEnabled = true;

    @Column(name = "appointments_enabled", nullable = false)
    private boolean appointmentsEnabled = true;

    @Column(name = "vaccinations_enabled", nullable = false)
    private boolean vaccinationsEnabled = true;

    @Column(name = "rescue_enabled", nullable = false)
    private boolean rescueEnabled = true;

    @Column(name = "adoptions_enabled", nullable = false)
    private boolean adoptionsEnabled = true;

    @Column(name = "pharmacy_enabled", nullable = false)
    private boolean pharmacyEnabled = true;

    @Column(length = 120)
    private String zone;

    protected NotificationPreference() {}

    public NotificationPreference(Long recipientId) {
        this.recipientId = recipientId;
    }

    public Long getRecipientId() { return recipientId; }
    public boolean isInAppEnabled() { return inAppEnabled; }
    public boolean isAppointmentsEnabled() { return appointmentsEnabled; }
    public boolean isVaccinationsEnabled() { return vaccinationsEnabled; }
    public boolean isRescueEnabled() { return rescueEnabled; }
    public boolean isAdoptionsEnabled() { return adoptionsEnabled; }
    public boolean isPharmacyEnabled() { return pharmacyEnabled; }
    public String getZone() { return zone; }

    public boolean accepts(String type, String eventZone) {
        if (!inAppEnabled) {
            return false;
        }
        String normalized = type == null ? "" : type.toUpperCase();
        if (normalized.contains("RENDEZ") || normalized.contains("APPOINTMENT")) {
            return appointmentsEnabled;
        }
        if (normalized.contains("VACCIN")) {
            return vaccinationsEnabled;
        }
        if (normalized.contains("RESCUE") || normalized.contains("SAUVETAGE")
                || normalized.contains("URGENCE")) {
            return rescueEnabled && (zone == null || eventZone == null
                    || zone.equalsIgnoreCase(eventZone.trim()));
        }
        if (normalized.contains("ADOPTION") || normalized.contains("ANNONCE")) {
            return adoptionsEnabled;
        }
        if (normalized.contains("PHARMA") || normalized.contains("MEDIC")) {
            return pharmacyEnabled;
        }
        return true;
    }

    public void update(boolean inAppEnabled, boolean appointmentsEnabled,
                       boolean vaccinationsEnabled, boolean rescueEnabled,
                       boolean adoptionsEnabled, boolean pharmacyEnabled, String zone) {
        this.inAppEnabled = inAppEnabled;
        this.appointmentsEnabled = appointmentsEnabled;
        this.vaccinationsEnabled = vaccinationsEnabled;
        this.rescueEnabled = rescueEnabled;
        this.adoptionsEnabled = adoptionsEnabled;
        this.pharmacyEnabled = pharmacyEnabled;
        this.zone = zone == null || zone.isBlank() ? null : zone.trim();
    }
}
