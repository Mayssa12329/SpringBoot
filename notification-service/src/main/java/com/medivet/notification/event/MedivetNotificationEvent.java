package com.medivet.notification.event;

/**
 * Message recu depuis le bus RabbitMQ : identique au contrat d'ingestion REST
 * ({@link com.medivet.notification.dto.NotificationEventRequest}).
 */
public record MedivetNotificationEvent(
    String eventId,
    Long recipientId,
    String type,
    String titre,
    String message,
    String zone) {
}
