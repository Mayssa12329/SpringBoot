package com.medivet.admin.event;

/**
 * Action sensible publiee par un service metier sur le bus RabbitMQ (RM15).
 *
 * <p>{@code eventId} est la cle de deduplication : un meme evenement rejoue n'est enregistre
 * qu'une seule fois (RM14). {@code service} identifie l'emetteur ; {@code actorEmail} peut etre
 * absent quand l'action est declenchee par un service.</p>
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
