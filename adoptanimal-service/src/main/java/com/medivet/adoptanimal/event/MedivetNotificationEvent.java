package com.medivet.adoptanimal.event;

/**
 * Contrat de message unifie echange sur le bus RabbitMQ (scenario 19).
 * {@code eventId} sert de cle de deduplication cote NotificationService (RM14).
 */
public record MedivetNotificationEvent(
    String eventId,
    Long recipientId,
    String type,
    String titre,
    String message,
    String zone) {
}
