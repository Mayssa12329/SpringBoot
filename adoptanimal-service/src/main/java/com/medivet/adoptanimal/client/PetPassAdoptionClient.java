package com.medivet.adoptanimal.client;

import com.medivet.adoptanimal.model.Annonce;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Rattache au candidat l'animal d'une annonce dont la candidature vient d'etre acceptee.
 * L'animal reference par l'annonce (animalId) existe deja dans PetPass : on transfere son
 * proprietaire. A defaut, une fiche est creee a partir des donnees de l'annonce.
 * Le JWT de l'appelant (administrateur) est propage : PetPass autorise un role professionnel
 * a cibler un proprietaire (regle P02). Un echec ne bloque jamais la decision d'adoption.
 */
@Slf4j
@Component
public class PetPassAdoptionClient {

    private final RestClient restClient;

    public PetPassAdoptionClient(@Qualifier("petPassHttpClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public void rattacherAnimalAuCandidat(Annonce annonce, Long candidatId) {
        if (annonce == null || candidatId == null) {
            return;
        }
        String jeton = AuthorizationCourante.valeur();
        try {
            if (annonce.getAnimalId() != null && transferer(annonce.getAnimalId(), candidatId, jeton)) {
                return;
            }
            creer(annonce, candidatId, jeton);
        } catch (RestClientException e) {
            log.warn("PetPass n'a pas pu rattacher l'animal de l'annonce {} au candidat {} : {}",
                    annonce.getId(), candidatId, e.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    private boolean transferer(Long animalId, Long candidatId, String jeton) {
        try {
            Map<String, Object> fiche = restClient.get()
                    .uri("/api/v1/animals/{id}", animalId)
                    .headers(h -> transmettreJeton(h, jeton))
                    .retrieve()
                    .body(Map.class);
            if (fiche == null) {
                return false;
            }
            fiche.put("ownerId", candidatId);
            restClient.put()
                    .uri("/api/v1/animals/{id}", animalId)
                    .contentType(MediaType.APPLICATION_JSON)
                    .headers(h -> transmettreJeton(h, jeton))
                    .body(fiche)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Animal PetPass {} rattache au candidat {}", animalId, candidatId);
            return true;
        } catch (HttpClientErrorException.NotFound e) {
            log.warn("Animal PetPass {} introuvable ; creation d'une fiche pour le candidat {}",
                    animalId, candidatId);
            return false;
        }
    }

    private void creer(Annonce annonce, Long candidatId, String jeton) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ownerId", candidatId);
        body.put("name", annonce.getNom());
        body.put("species", annonce.getEspece());
        body.put("microchipId", annonce.getPuce());
        body.put("photoUrl", annonce.getPhotoUrl());
        body.put("description", annonce.getDescription());
        restClient.post()
                .uri("/api/v1/animals")
                .contentType(MediaType.APPLICATION_JSON)
                .headers(h -> transmettreJeton(h, jeton))
                .body(body)
                .retrieve()
                .toBodilessEntity();
        log.info("Animal de l'annonce {} cree dans PetPass pour le candidat {}", annonce.getId(), candidatId);
    }

    private static void transmettreJeton(HttpHeaders headers, String jeton) {
        if (jeton != null && !jeton.isBlank()) {
            headers.set(HttpHeaders.AUTHORIZATION, jeton);
        }
    }
}
