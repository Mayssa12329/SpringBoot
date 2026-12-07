package com.medivet.vetbooking.event;

/**
 * Message publie sur le bus d'evenements RabbitMQ et consomme par NotificationService
 * (scenario 19). {@code eventId} sert de cle de deduplication (RM14).
 */
public record MedivetNotificationEvent(
    String eventId,
    Long recipientId,
    String type,
    String titre,
    String message,
    String zone) {
}
