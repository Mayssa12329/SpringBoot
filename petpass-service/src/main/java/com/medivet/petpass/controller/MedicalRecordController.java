package com.medivet.petpass.controller;

import com.medivet.petpass.dto.request.MedicalRecordRequest;
import com.medivet.petpass.dto.response.AnimalResponse;
import com.medivet.petpass.dto.response.MedicalRecordResponse;
import com.medivet.petpass.exception.ResourceNotFoundException;
import com.medivet.petpass.model.MedicalRecord;
import com.medivet.petpass.service.AnimalService;
import com.medivet.petpass.service.MedicalRecordService;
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
 * REST Controller pour le dossier médical et les consultations (PetPass - US09 / P04).
 */
@RestController
@RequestMapping("/api/v1/animals/{animalId}/medical-records")
@CrossOrigin(origins = "*")
@Tag(name = "PetPass - Dossier Médical", description = "Consultations, diagnostics et actes médicaux par animal")
public class MedicalRecordController {

    @Autowired
    private MedicalRecordService medicalRecordService;

    @Autowired
    private VetAuthorizationService vetAuthorizationService;

    @Autowired
    private AnimalService animalService;

    @GetMapping
    @Operation(summary = "Consulter l'historique médical d'un animal (US09 / P04)")
    public ResponseEntity<List<MedicalRecordResponse>> getMedicalRecords(
            @PathVariable Long animalId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        enforceReadAccess(animalId, callerRole, callerUserId, callerEmail);
        return ResponseEntity.ok(medicalRecordService.getMedicalRecordsByAnimal(animalId));
    }

    @PostMapping
    @Operation(summary = "Ajouter un acte médical / consultation (US09)")
    public ResponseEntity<MedicalRecordResponse> addMedicalRecord(
            @PathVariable Long animalId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail,
            @Valid @RequestBody MedicalRecordRequest request) {
        enforceWriteAccess(animalId, callerRole, callerUserId, callerEmail);
        MedicalRecordResponse created = medicalRecordService.addMedicalRecord(animalId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Obtenir un acte médical spécifique par ID")
    public ResponseEntity<MedicalRecordResponse> getMedicalRecord(
            @PathVariable Long animalId,
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        enforceReadAccess(animalId, callerRole, callerUserId, callerEmail);
        requireRecordBelongsToAnimal(animalId, id);
        return ResponseEntity.ok(medicalRecordService.getMedicalRecord(id));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Mettre à jour un acte médical existant")
    public ResponseEntity<MedicalRecordResponse> updateMedicalRecord(
            @PathVariable Long animalId,
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail,
            @Valid @RequestBody MedicalRecordRequest request) {
        enforceWriteAccess(animalId, callerRole, callerUserId, callerEmail);
        requireRecordBelongsToAnimal(animalId, id);
        return ResponseEntity.ok(medicalRecordService.updateMedicalRecord(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Supprimer un acte médical")
    public ResponseEntity<Void> deleteMedicalRecord(
            @PathVariable Long animalId,
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        enforceWriteAccess(animalId, callerRole, callerUserId, callerEmail);
        requireRecordBelongsToAnimal(animalId, id);
        medicalRecordService.deleteMedicalRecord(id);
        return ResponseEntity.noContent().build();
    }

    /**
     * P04 : la lecture du dossier médical est réservée au propriétaire de l'animal,
     * à un vétérinaire disposant d'une autorisation active, ou aux rôles professionnels exemptés.
     * L'identité provient du JWT signé (attributs de requête) et non d'en-têtes client.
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
     * P04 : l'écriture d'un acte médical est réservée aux vétérinaires autorisés (autorisation
     * FULL_ACCESS active) et aux administrateurs. Le propriétaire ne peut pas modifier un acte
     * clinique réservé à la responsabilité du vétérinaire.
     */
    private void enforceWriteAccess(Long animalId, String callerRole, Long callerUserId, String callerEmail) {
        if (isVetRole(callerRole)) {
            vetAuthorizationService.enforceVetAccessIfVet(animalId, callerRole, callerUserId, callerEmail, true);
            return;
        }
        if (isAdminRole(callerRole)) {
            return;
        }
        throw new AccessDeniedException(
                "Accès refusé : seuls les vétérinaires autorisés peuvent ajouter, modifier ou supprimer un acte médical.");
    }

    /** L'acte médical référencé doit appartenir à l'animal ciblé par l'URL. */
    private void requireRecordBelongsToAnimal(Long animalId, Long recordId) {
        MedicalRecord record = medicalRecordService.getMedicalRecordById(recordId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Acte médical introuvable avec l'identifiant : " + recordId));
        if (!animalId.equals(record.getAnimalId())) {
            throw new ResourceNotFoundException(
                    "Acte médical introuvable pour cet animal : " + recordId);
        }
    }

    /** Vrai si le rôle est un vétérinaire (règle d'autorisation dédiée). */
    private static boolean isVetRole(String role) {
        return role != null && "VETERINAIRE".equalsIgnoreCase(role.trim());
    }

    /** Vrai si le rôle est administrateur (peut administrer les actes médicaux). */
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
