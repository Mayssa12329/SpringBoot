package com.medivet.petpass.controller;

import com.medivet.petpass.dto.request.MedicationRequest;
import com.medivet.petpass.dto.response.AnimalResponse;
import com.medivet.petpass.dto.response.MedicationResponse;
import com.medivet.petpass.exception.ResourceNotFoundException;
import com.medivet.petpass.service.AnimalService;
import com.medivet.petpass.service.MedicationService;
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
 * REST Controller pour la gestion des prescriptions médicamenteuses (PetPass - US09 / P06).
 *
 * <p>L'identité de l'appelant provient du JWT signé (attributs de requête {@code callerRole},
 * {@code callerUserId}, {@code callerEmail} posés par le filtre JWT local) et non d'en-têtes
 * client forgeables.</p>
 */
@RestController
@RequestMapping("/api/v1/animals/{animalId}/medications")
@CrossOrigin(origins = "*")
@Tag(name = "PetPass - Médicaments & Prescriptions", description = "Traitements en cours et posologies")
public class MedicationController {

    @Autowired
    private MedicationService medicationService;

    @Autowired
    private VetAuthorizationService vetAuthorizationService;

    @Autowired
    private AnimalService animalService;

    @GetMapping
    @Operation(summary = "Lister les médicaments prescrits pour un animal (US09)")
    public ResponseEntity<List<MedicationResponse>> getMedications(
            @PathVariable Long animalId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        enforceReadAccess(animalId, callerRole, callerUserId, callerEmail);
        return ResponseEntity.ok(medicationService.getMedicationsByAnimal(animalId));
    }

    @PostMapping
    @Operation(summary = "Prescrire un nouveau traitement médicamenteux (US09)")
    public ResponseEntity<MedicationResponse> addMedication(
            @PathVariable Long animalId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail,
            @Valid @RequestBody MedicationRequest request) {
        enforceWriteAccess(animalId, callerRole, callerUserId, callerEmail);
        MedicationResponse created = medicationService.addMedication(animalId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Consulter le détail d'un traitement")
    public ResponseEntity<MedicationResponse> getMedication(
            @PathVariable Long animalId,
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        enforceReadAccess(animalId, callerRole, callerUserId, callerEmail);
        requireMedicationBelongsToAnimal(animalId, id);
        return ResponseEntity.ok(medicationService.getMedication(id));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Mettre à jour la posologie ou l'état d'un traitement")
    public ResponseEntity<MedicationResponse> updateMedication(
            @PathVariable Long animalId,
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail,
            @Valid @RequestBody MedicationRequest request) {
        enforceWriteAccess(animalId, callerRole, callerUserId, callerEmail);
        requireMedicationBelongsToAnimal(animalId, id);
        return ResponseEntity.ok(medicationService.updateMedication(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Supprimer un traitement médicamenteux")
    public ResponseEntity<Void> deleteMedication(
            @PathVariable Long animalId,
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        enforceWriteAccess(animalId, callerRole, callerUserId, callerEmail);
        requireMedicationBelongsToAnimal(animalId, id);
        medicationService.deleteMedication(id);
        return ResponseEntity.noContent().build();
    }

    /**
     * P06 : la lecture des médicaments est réservée au propriétaire de l'animal,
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
     * P06 : l'écriture est ouverte au propriétaire de l'animal (déclaration d'un traitement reçu
     * à l'extérieur), à un vétérinaire disposant d'une autorisation FULL_ACCESS active, et aux
     * administrateurs. Le propriétaire ne peut agir que sur ses propres animaux.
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
                    "Accès refusé : vous ne pouvez gérer que les médicaments de vos propres animaux.");
        }
    }

    /** Le traitement référencé doit appartenir à l'animal ciblé par l'URL. */
    private void requireMedicationBelongsToAnimal(Long animalId, Long medicationId) {
        MedicationResponse medication = medicationService.getMedication(medicationId);
        if (!animalId.equals(medication.getAnimalId())) {
            throw new ResourceNotFoundException(
                    "Traitement introuvable pour cet animal : " + medicationId);
        }
    }

    /** Vrai si le rôle est un vétérinaire (règle d'autorisation dédiée). */
    private static boolean isVetRole(String role) {
        return role != null && "VETERINAIRE".equalsIgnoreCase(role.trim());
    }

    /** Vrai si le rôle est administrateur (peut administrer les traitements). */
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
