package com.medivet.adoptanimal.dto;

import com.medivet.adoptanimal.model.DecisionHistorique;

import java.time.LocalDateTime;

/** Vue d'une entrée du journal des décisions (decision_historique). */
public record HistoriqueResponse(Long id, String decision, String motif, LocalDateTime createdAt) {

    public static HistoriqueResponse from(DecisionHistorique d) {
        return new HistoriqueResponse(d.getId(), d.getDecision(), d.getMotif(), d.getCreatedAt());
    }
}
