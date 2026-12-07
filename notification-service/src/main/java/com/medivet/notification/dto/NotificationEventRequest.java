package com.medivet.notification.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record NotificationEventRequest(
        @NotBlank @Size(max = 160) String eventId,
        @NotNull Long recipientId,
        @NotBlank @Size(max = 50) String type,
        @NotBlank @Size(max = 120) String titre,
        @NotBlank @Size(max = 1000) String message,
        @Size(max = 120) String zone) {
}
