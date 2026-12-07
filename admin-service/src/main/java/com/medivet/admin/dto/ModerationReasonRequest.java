package com.medivet.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ModerationReasonRequest(
        @NotBlank @Size(max = 1000) String reason,
        Long actorId) {
}
