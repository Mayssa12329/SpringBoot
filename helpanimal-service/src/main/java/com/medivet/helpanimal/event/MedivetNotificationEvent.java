package com.medivet.helpanimal.event;

/**
 * Message publie sur le bus d'evenements RabbitMQ et consomme par NotificationService
 * (scenario 19 : notifications asynchrones dedupliquees).
 *
 * <p>{@code eventId} est la cle de deduplication : un meme evenement rejoue ne doit produire
 * qu'une seule notification (RM14).</p>
 */
public record MedivetNotificationEvent(
    String eventId,
    Long recipientId,
    String type,
    String titre,
    String message,
    String zone) {
}
