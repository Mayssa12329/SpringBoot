package com.medivet.helpanimal.event;

/**
 * Action sensible publiee sur le bus RabbitMQ a destination d'AdminService (RM15).
 *
 * <p>{@code eventId} est la cle de deduplication cote AdminService (RM14) : un meme evenement
 * rejoue n'apparait qu'une fois dans le journal centralise.</p>
 */
public record MedivetAuditEvent(
    String eventId,
    String service,
    String action,
    String targetType,
    Long targetId,
    Long actorId,
    String actorEmail,
    String details,
    String occurredAt) {
}
