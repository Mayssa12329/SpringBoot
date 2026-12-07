package com.medivet.adoptanimal.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import com.medivet.adoptanimal.model.StatutCandidature;

/** Décision d'administration portée sur une candidature : accepter ou refuser. */
public record AdminDecisionCandidatureRequest(
        @NotNull StatutCandidature statut,
        @Size(max = 500) String commentaire,
        @NotNull Long actorId) {
}
