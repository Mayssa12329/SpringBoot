package com.medivet.vetbooking.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.time.LocalTime;

/**
 * Represents an exception to the vet's regular availability schedule.
 * Examples:
 *  - Closing / absence on a specific date
 *  - Special hours on a specific date
 */
@Entity
@Table(name = "vet_availability_exceptions")
public class VetAvailabilityException {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "vet_id", nullable = false)
    private Vet vet;

    /**
     * The specific date this exception applies to.
     */
    @NotNull
    @Column(nullable = false)
    private LocalDate date;

    /**
     * Type: CLOSED (unavailable all day) or CUSTOM_HOURS (special hours).
     */
    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ExceptionType type;

    /**
     * If type = CUSTOM_HOURS, the custom start time.
     */
    @Column(name = "custom_start_time")
    private LocalTime customStartTime;

    /**
     * If type = CUSTOM_HOURS, the custom end time.
     */
    @Column(name = "custom_end_time")
    private LocalTime customEndTime;

    /**
     * Optional reason/note (e.g., "Vacation", "Conference", "Emergency").
     */
    @Column(columnDefinition = "TEXT")
    private String reason;

    // ── Enum ────────────────────────────────────────────────────────────────

    public enum ExceptionType {
        CLOSED,
        CUSTOM_HOURS
    }

    // ── Constructors ────────────────────────────────────────────────────────

    public VetAvailabilityException() {}

    public VetAvailabilityException(Vet vet, LocalDate date, ExceptionType type, String reason) {
        this.vet = vet;
        this.date = date;
        this.type = type;
        this.reason = reason;
    }

    // ── Getters & Setters ───────────────────────────────────────────────────

    public Long getId() { return id; }

    public Vet getVet() { return vet; }
    public void setVet(Vet vet) { this.vet = vet; }

    public LocalDate getDate() { return date; }
    public void setDate(LocalDate date) { this.date = date; }

    public ExceptionType getType() { return type; }
    public void setType(ExceptionType type) { this.type = type; }

    public LocalTime getCustomStartTime() { return customStartTime; }
    public void setCustomStartTime(LocalTime customStartTime) { this.customStartTime = customStartTime; }

    public LocalTime getCustomEndTime() { return customEndTime; }
    public void setCustomEndTime(LocalTime customEndTime) { this.customEndTime = customEndTime; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
}
