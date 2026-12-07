package com.medivet.adoptanimal.service;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.medivet.adoptanimal.client.NotificationClient;
import com.medivet.adoptanimal.client.PetPassAdoptionClient;
import com.medivet.adoptanimal.dto.CandidatureRequest;
import com.medivet.adoptanimal.dto.HistoriqueResponse;
import com.medivet.adoptanimal.dto.RencontreResponse;
import com.medivet.adoptanimal.dto.SuiviCandidatureResponse;
import com.medivet.adoptanimal.model.Annonce;
import com.medivet.adoptanimal.model.Candidature;
import com.medivet.adoptanimal.model.StatutAnnonce;
import com.medivet.adoptanimal.model.StatutCandidature;
import com.medivet.adoptanimal.exception.ConflitMetierException;
import com.medivet.adoptanimal.exception.RessourceIntrouvableException;
import com.medivet.adoptanimal.repository.AnnonceRepository;
import com.medivet.adoptanimal.repository.CandidatureRepository;
import com.medivet.adoptanimal.repository.DecisionHistoriqueRepository;
import com.medivet.adoptanimal.repository.RencontreRepository;

import java.util.List;

@Service
@RequiredArgsConstructor
public class CandidatureService {

    private static final List<StatutCandidature> STATUTS_ACTIFS =
            List.of(StatutCandidature.SOUMISE, StatutCandidature.EN_EXAMEN);

    private final AnnonceRepository annonceRepository;
    private final CandidatureRepository candidatureRepository;
    private final RencontreRepository rencontreRepository;
    private final DecisionHistoriqueRepository decisionHistoriqueRepository;
    private final HistoriqueService historiqueService;
    private final NotificationClient notificationClient;
    private final PetPassAdoptionClient petPassAdoptionClient;

    /** US29 : une seule candidature active par candidat et par annonce ; refus si l'animal est déjà adopté. */
    @Transactional
    public Candidature soumettre(Long annonceId, CandidatureRequest req) {
        Annonce annonce = annonceRepository.findById(annonceId)
                .orElseThrow(() -> new RessourceIntrouvableException("Annonce " + annonceId + " introuvable"));
        if (annonce.getStatut() == StatutAnnonce.CLOTUREE) {
            throw new ConflitMetierException("Cet animal a déjà été adopté");
        }
        if (annonce.getStatut() != StatutAnnonce.ACTIVE) {
            throw new ConflitMetierException("Cette annonce n'accepte pas de candidatures (statut : "
                    + annonce.getStatut() + ")");
        }
        if (candidatureRepository.existsByAnnonceIdAndCandidatIdAndStatutIn(
                annonceId, req.candidatId(), STATUTS_ACTIFS)) {
            throw new ConflitMetierException("Une candidature active existe déjà pour ce candidat et cette annonce");
        }

        Candidature candidature = new Candidature();
        candidature.setAnnonceId(annonceId);
        candidature.setCandidatId(req.candidatId());
        candidature.setCommentaire(req.commentaire());
        try {
            candidature = candidatureRepository.saveAndFlush(candidature);
        } catch (DataIntegrityViolationException e) {
            // l'index unique partiel a rattrapé une soumission concurrente
            throw new ConflitMetierException("Une candidature active existe déjà pour ce candidat et cette annonce");
        }
        historiqueService.enregistrer("CANDIDATURE", candidature.getId(), "SOUMISE", req.candidatId(), null);
        notificationClient.notifier("CANDIDATURE_SOUMISE", candidature.getId(), req.candidatId(),
                "Votre demande d'adoption a bien été reçue et sera examinée");
        return candidature;
    }

    public List<Candidature> lister(Long annonceId) {
        if (!annonceRepository.existsById(annonceId)) {
            throw new RessourceIntrouvableException("Annonce " + annonceId + " introuvable");
        }
        return candidatureRepository.findByAnnonceIdOrderByCreatedAtAsc(annonceId);
    }

    /**
     * US / Scénario 3 : suivi des candidatures d'un propriétaire.
     * Le backend consulte candidature, l'annonce associée, la rencontre éventuelle et decision_historique.
     */
    @Transactional(readOnly = true)
    public List<SuiviCandidatureResponse> suivreParCandidat(Long candidatId) {
        return candidatureRepository.findByCandidatIdOrderByCreatedAtDesc(candidatId).stream()
                .map(this::versSuivi)
                .toList();
    }

    private SuiviCandidatureResponse versSuivi(Candidature c) {
        Annonce annonce = annonceRepository.findById(c.getAnnonceId()).orElse(null);
        RencontreResponse rencontre = rencontreRepository
                .findFirstByCandidatureIdOrderByDateRencontreDesc(c.getId())
                .map(RencontreResponse::from)
                .orElse(null);
        List<HistoriqueResponse> historique = decisionHistoriqueRepository
                .findByEntiteAndEntiteIdOrderByCreatedAtAsc("CANDIDATURE", c.getId()).stream()
                .map(HistoriqueResponse::from)
                .toList();
        return SuiviCandidatureResponse.from(c,
                annonce == null ? null : annonce.getNom(),
                annonce == null ? null : annonce.getEspece(),
                annonce == null ? null : annonce.getPhotoUrl(),
                rencontre, historique);
    }

    /** Administration : liste toutes les candidatures avec le suivi complet (annonce + historique + rencontre). */
    @Transactional(readOnly = true)
    public List<SuiviCandidatureResponse> listerPourAdmin() {
        return candidatureRepository.findAll().stream()
                .map(this::versSuivi)
                .toList();
    }

    /**
     * Décision d'administration : accepter ou refuser une candidature.
     * Une candidature encore SOUMISE est d'abord prise en charge (EN_EXAMEN) afin de respecter
     * la machine à états, puis reçoit la décision finale.
     */
    @Transactional
    public Candidature deciderParAdmin(Long id, StatutCandidature cible, String commentaire, Long acteurId) {
        if (cible != StatutCandidature.ACCEPTEE && cible != StatutCandidature.REFUSEE) {
            throw new ConflitMetierException("Une décision d'administration doit être ACCEPTEE ou REFUSEE");
        }
        Candidature candidature = candidatureRepository.findById(id)
                .orElseThrow(() -> new RessourceIntrouvableException("Candidature " + id + " introuvable"));
        StatutCandidature actuel = candidature.getStatut();
        if (actuel == StatutCandidature.ACCEPTEE || actuel == StatutCandidature.REFUSEE) {
            throw new ConflitMetierException("Cette candidature a déjà été traitée (" + actuel + ")");
        }
        if (actuel == StatutCandidature.SOUMISE) {
            candidature.setStatut(StatutCandidature.EN_EXAMEN);
            historiqueService.enregistrer("CANDIDATURE", id, "SOUMISE->EN_EXAMEN", acteurId,
                    "Prise en charge par l'administration");
        }
        candidature.setStatut(cible);
        if (commentaire != null) {
            candidature.setCommentaire(commentaire);
        }
        Candidature enregistree = candidatureRepository.save(candidature);
        historiqueService.enregistrer("CANDIDATURE", id, StatutCandidature.EN_EXAMEN + "->" + cible, acteurId, commentaire);
        if (cible == StatutCandidature.ACCEPTEE) {
            rattacherAnimalAdopte(candidature);
        }
        notificationClient.notifier("CANDIDATURE_" + cible, id, candidature.getCandidatId(),
                "Votre candidature a été " + (cible == StatutCandidature.ACCEPTEE ? "acceptée" : "refusée"));
        return enregistree;
    }

    /** US30 : Soumise -> En examen -> Acceptée / Refusée uniquement, sinon 409. */
    @Transactional
    public Candidature changerStatut(Long id, StatutCandidature cible, String commentaire, Long acteurId) {
        Candidature candidature = candidatureRepository.findById(id)
                .orElseThrow(() -> new RessourceIntrouvableException("Candidature " + id + " introuvable"));
        StatutCandidature actuel = candidature.getStatut();
        if (!actuel.peutPasserA(cible)) {
            throw new ConflitMetierException("Transition invalide : " + actuel + " -> " + cible);
        }
        candidature.setStatut(cible);
        if (commentaire != null) {
            candidature.setCommentaire(commentaire);
        }
        Candidature enregistree = candidatureRepository.save(candidature);
        historiqueService.enregistrer("CANDIDATURE", id, actuel + "->" + cible, acteurId, commentaire);
        if (cible == StatutCandidature.ACCEPTEE) {
            rattacherAnimalAdopte(candidature);
        }
        if (cible == StatutCandidature.ACCEPTEE || cible == StatutCandidature.REFUSEE) {
            notificationClient.notifier("CANDIDATURE_" + cible, id, candidature.getCandidatId(),
                    "Votre candidature a été " + (cible == StatutCandidature.ACCEPTEE ? "acceptée" : "refusée"));
        }
        return enregistree;
    }

    /** Ajoute l'animal de l'annonce a la liste PetPass du candidat retenu. */
    private void rattacherAnimalAdopte(Candidature candidature) {
        Annonce annonce = annonceRepository.findById(candidature.getAnnonceId()).orElse(null);
        if (annonce != null) {
            petPassAdoptionClient.rattacherAnimalAuCandidat(annonce, candidature.getCandidatId());
            annonce.setStatut(StatutAnnonce.CLOTUREE);
            annonceRepository.save(annonce);
        }
    }
}
