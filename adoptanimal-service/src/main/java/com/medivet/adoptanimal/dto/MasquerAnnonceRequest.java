package com.medivet.adoptanimal.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record MasquerAnnonceRequest(
        @NotBlank @Size(max = 1000) String reason,
        @NotNull Long actorId) {
}
