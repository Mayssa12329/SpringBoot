package com.medivet.adoptanimal.dto;

import com.medivet.adoptanimal.model.Candidature;
import com.medivet.adoptanimal.model.StatutCandidature;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Vue de suivi d'une candidature : la candidature, l'annonce associée, la rencontre éventuelle
 * et l'historique des décisions (decision_historique).
 */
public record SuiviCandidatureResponse(
        Long id, Long annonceId, String annonceNom, String annonceEspece, String annoncePhotoUrl,
        Long candidatId, StatutCandidature statut, String commentaire, LocalDateTime createdAt,
        RencontreResponse rencontre, List<HistoriqueResponse> historique) {

    public static SuiviCandidatureResponse from(Candidature c, String annonceNom, String annonceEspece,
                                                String annoncePhotoUrl, RencontreResponse rencontre,
                                                List<HistoriqueResponse> historique) {
        return new SuiviCandidatureResponse(c.getId(), c.getAnnonceId(), annonceNom, annonceEspece,
                annoncePhotoUrl, c.getCandidatId(), c.getStatut(), c.getCommentaire(), c.getCreatedAt(),
                rencontre, historique);
    }
}
