package com.medivet.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record RoleUpdateRequest(
        @NotBlank
        @Pattern(regexp = "UTILISATEUR|VETERINAIRE|ADMINISTRATEUR")
        String role) {
}
