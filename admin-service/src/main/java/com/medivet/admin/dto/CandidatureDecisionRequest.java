package com.medivet.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Décision d'administration portée sur une candidature d'adoption : accepter ou refuser. */
public record CandidatureDecisionRequest(
        @NotBlank String statut,
        @Size(max = 500) String commentaire) {
}
