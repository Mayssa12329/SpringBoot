package com.medivet.vetpharma.event;

public record MedivetNotificationEvent(
        String eventId,
        Long recipientId,
        String type,
        String titre,
        String message,
        String zone
) {
}
