package com.medivet.vetbooking.enums;

/**
 * Describes which business event triggered the notification (US17).
 */
public enum NotificationType {
    APPOINTMENT_REQUESTED,   // Demande envoyée par le propriétaire (en attente)
    APPOINTMENT_CONFIRMED,   // Confirmé par le vétérinaire
    APPOINTMENT_REJECTED,    // Refusé par le vétérinaire
    APPOINTMENT_MODIFIED,    // Rendez-vous déplacé / proposition
    APPOINTMENT_CANCELLED,   // Rendez-vous annulé
    APPOINTMENT_COMPLETED,   // Consultation terminée + compte rendu créé dans PetPass
    WAITING_LIST_OFFER       // US18 — créneau libéré proposé à l'owner en attente
}
