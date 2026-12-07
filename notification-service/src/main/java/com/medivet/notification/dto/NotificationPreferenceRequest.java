package com.medivet.notification.dto;

import jakarta.validation.constraints.Size;

public record NotificationPreferenceRequest(
        Boolean inAppEnabled,
        Boolean appointmentsEnabled,
        Boolean vaccinationsEnabled,
        Boolean rescueEnabled,
        Boolean adoptionsEnabled,
        Boolean pharmacyEnabled,
        @Size(max = 120) String zone) {
}
