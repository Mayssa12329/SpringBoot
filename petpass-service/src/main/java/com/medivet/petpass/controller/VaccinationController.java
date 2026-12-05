package com.medivet.petpass.controller;

import com.medivet.petpass.dto.request.VaccinationRequest;
import com.medivet.petpass.dto.response.AnimalResponse;
import com.medivet.petpass.dto.response.VaccinationResponse;
import com.medivet.petpass.exception.ResourceNotFoundException;
import com.medivet.petpass.service.AnimalService;
import com.medivet.petpass.service.VaccinationService;
import com.medivet.petpass.service.VetAuthorizationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * REST Controller pour la gestion des vaccins (PetPass - US10 / P05).
 *
 * <p>L'identité de l'appelant provient du JWT signé (attributs de requête {@code callerRole},
 * {@code callerUserId}, {@code callerEmail} posés par le filtre JWT local) et non d'en-têtes
 * client forgeables.</p>
 */
@RestController
@RequestMapping("/api/v1/animals/{animalId}/vaccinations")
@CrossOrigin(origins = "*")
@Tag(name = "PetPass - Vaccinations", description = "Carnet vaccinal et rappels de vaccins")
public class VaccinationController {

    @Autowired
    private VaccinationService vaccinationService;

    @Autowired
    private VetAuthorizationService vetAuthorizationService;

    @Autowired
    private AnimalService animalService;

    @GetMapping
    @Operation(summary = "Lister toutes les vaccinations d'un animal (US10)")
    public ResponseEntity<List<VaccinationResponse>> getVaccinations(
            @PathVariable Long animalId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        enforceReadAccess(animalId, callerRole, callerUserId, callerEmail);
        return ResponseEntity.ok(vaccinationService.getVaccinationsByAnimal(animalId));
    }

    @PostMapping
    @Operation(summary = "Ajouter un vaccin au carnet (US10)")
    public ResponseEntity<VaccinationResponse> addVaccination(
            @PathVariable Long animalId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail,
            @Valid @RequestBody VaccinationRequest request) {
        enforceWriteAccess(animalId, callerRole, callerUserId, callerEmail);
        VaccinationResponse created = vaccinationService.addVaccination(animalId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Consulter un vaccin spécifique")
    public ResponseEntity<VaccinationResponse> getVaccination(
            @PathVariable Long animalId,
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        enforceReadAccess(animalId, callerRole, callerUserId, callerEmail);
        requireVaccinationBelongsToAnimal(animalId, id);
        return ResponseEntity.ok(vaccinationService.getVaccination(id));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Mettre à jour un enregistrement vaccinal")
    public ResponseEntity<VaccinationResponse> updateVaccination(
            @PathVariable Long animalId,
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail,
            @Valid @RequestBody VaccinationRequest request) {
        enforceWriteAccess(animalId, callerRole, callerUserId, callerEmail);
        requireVaccinationBelongsToAnimal(animalId, id);
        return ResponseEntity.ok(vaccinationService.updateVaccination(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Supprimer un vaccin")
    public ResponseEntity<Void> deleteVaccination(
            @PathVariable Long animalId,
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        enforceWriteAccess(animalId, callerRole, callerUserId, callerEmail);
        requireVaccinationBelongsToAnimal(animalId, id);
        vaccinationService.deleteVaccination(id);
        return ResponseEntity.noContent().build();
    }

    /**
     * P05 : la lecture du carnet vaccinal est réservée au propriétaire de l'animal,
     * à un vétérinaire disposant d'une autorisation active, ou aux rôles professionnels exemptés.
     */
    private void enforceReadAccess(Long animalId, String callerRole, Long callerUserId, String callerEmail) {
        if (isVetRole(callerRole)) {
            vetAuthorizationService.enforceVetAccessIfVet(animalId, callerRole, callerUserId, callerEmail, false);
            return;
        }
        if (isOwnerSelfExempt(callerRole)) {
            return;
        }
        AnimalResponse animal = animalService.getAnimal(animalId);
        if (callerUserId == null || !callerUserId.equals(animal.getOwnerId())) {
            throw new AccessDeniedException("Accès refusé : cet animal n'appartient pas au propriétaire connecté.");
        }
    }

    /**
     * P05 : l'écriture du carnet vaccinal est ouverte au propriétaire de l'animal (déclaration
     * d'un vaccin reçu à l'extérieur), à un vétérinaire disposant d'une autorisation FULL_ACCESS
     * active, et aux administrateurs. Le propriétaire ne peut agir que sur ses propres animaux.
     */
    private void enforceWriteAccess(Long animalId, String callerRole, Long callerUserId, String callerEmail) {
        if (isVetRole(callerRole)) {
            vetAuthorizationService.enforceVetAccessIfVet(animalId, callerRole, callerUserId, callerEmail, true);
            return;
        }
        if (isAdminRole(callerRole)) {
            return;
        }
        AnimalResponse animal = animalService.getAnimal(animalId);
        if (callerUserId == null || !callerUserId.equals(animal.getOwnerId())) {
            throw new AccessDeniedException(
                    "Accès refusé : vous ne pouvez gérer que les vaccinations de vos propres animaux.");
        }
    }

    /** La vaccination référencée doit appartenir à l'animal ciblé par l'URL. */
    private void requireVaccinationBelongsToAnimal(Long animalId, Long vaccinationId) {
        VaccinationResponse vaccination = vaccinationService.getVaccination(vaccinationId);
        if (!animalId.equals(vaccination.getAnimalId())) {
            throw new ResourceNotFoundException(
                    "Vaccination introuvable pour cet animal : " + vaccinationId);
        }
    }

    /** Vrai si le rôle est un vétérinaire (règle d'autorisation dédiée). */
    private static boolean isVetRole(String role) {
        return role != null && "VETERINAIRE".equalsIgnoreCase(role.trim());
    }

    /** Vrai si le rôle est administrateur (peut administrer les vaccinations). */
    private static boolean isAdminRole(String role) {
        return role != null && "ADMINISTRATEUR".equalsIgnoreCase(role.trim());
    }

    /** Vrai si le rôle est exempté de la contrainte « propriétaire = soi-même » en lecture. */
    private static boolean isOwnerSelfExempt(String role) {
        if (role == null) {
            return false;
        }
        String normalized = role.trim().toUpperCase();
        return "VETERINAIRE".equals(normalized)
                || "ADMINISTRATEUR".equals(normalized)
                || "PHARMACIE".equals(normalized);
    }
}
