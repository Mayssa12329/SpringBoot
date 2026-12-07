package com.medivet.petpass.controller;

import com.medivet.petpass.dto.request.AnimalRequest;
import com.medivet.petpass.dto.response.AnimalResponse;
import com.medivet.petpass.dto.response.MedicalRecordResponse;
import com.medivet.petpass.dto.response.VaccinationResponse;
import com.medivet.petpass.service.AnimalService;
import com.medivet.petpass.service.MedicalRecordService;
import com.medivet.petpass.service.VaccinationService;
import com.medivet.petpass.service.VetAuthorizationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * REST Controller pour la gestion des profils animaux (PetPass - US07).
 */
@RestController
@RequestMapping("/api/v1/animals")
@CrossOrigin(origins = "*")
@Tag(name = "PetPass - Animaux", description = "Gestion des animaux de compagnie et de leur profil")
public class AnimalController {

    @Autowired
    private AnimalService animalService;

    @Autowired
    private MedicalRecordService medicalRecordService;

    @Autowired
    private VaccinationService vaccinationService;

    @Autowired
    private VetAuthorizationService vetAuthorizationService;

    @GetMapping
    @Operation(summary = "Lister tous les animaux (Usage administratif)")
    public ResponseEntity<List<AnimalResponse>> getAllAnimals() {
        return ResponseEntity.ok(animalService.getAllAnimals());
    }

    @GetMapping("/my-pets")
    @Operation(summary = "Lister les animaux du propriétaire connecté (US07)")
    public ResponseEntity<List<AnimalResponse>> getMyPets(
            @RequestParam(required = false) Long ownerId,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole) {
        // Règle P01 : un propriétaire ne voit que ses propres animaux. Les rôles
        // professionnels (VETERINAIRE / ADMINISTRATEUR / PHARMACIE) peuvent cibler un ownerId.
        Long targetOwnerId = isOwnerSelfExempt(callerRole)
                ? (ownerId != null ? ownerId : callerUserId)
                : callerUserId;
        if (targetOwnerId != null) {
            return ResponseEntity.ok(animalService.getAnimalsByOwner(targetOwnerId));
        }
        return ResponseEntity.ok(java.util.Collections.emptyList());
    }

    @GetMapping("/owner/{ownerId}")
    @Operation(summary = "Lister les animaux d'un propriétaire par son ID (Liaison Inter-service)")
    public ResponseEntity<List<AnimalResponse>> getAnimalsByOwnerId(@PathVariable Long ownerId) {
        return ResponseEntity.ok(animalService.getAnimalsByOwner(ownerId));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Obtenir les détails d'un animal par son ID")
    public ResponseEntity<AnimalResponse> getAnimalById(@PathVariable Long id) {
        return ResponseEntity.ok(animalService.getAnimal(id));
    }

    @PostMapping
    @Operation(summary = "Créer un nouveau profil animal (US07 / P02)")
    public ResponseEntity<AnimalResponse> createAnimal(
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestBody AnimalRequest request) {
        // Règle P02 : un propriétaire ne peut créer un animal que pour son propre compte (403 sinon).
        // Les rôles professionnels (VETERINAIRE / ADMINISTRATEUR / PHARMACIE) peuvent cibler un propriétaire.
        if (request.getOwnerId() == null) {
            request.setOwnerId(callerUserId);
        } else if (!isOwnerSelfExempt(callerRole)
                && (callerUserId == null || !request.getOwnerId().equals(callerUserId))) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        if (request.getOwnerId() == null) {
            return ResponseEntity.badRequest().build();
        }
        // Numéro de puce invalide : validation refusée (400).
        validerPuce(request.getMicrochipId());
        AnimalResponse created = animalService.createAnimal(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Mettre à jour un profil animal existant")
    public ResponseEntity<AnimalResponse> updateAnimal(
            @PathVariable Long id,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail,
            @Valid @RequestBody AnimalRequest request) {
        if (isVetRole(callerRole)) {
            vetAuthorizationService.enforceVetAccessIfVet(id, callerRole, callerUserId, callerEmail, true);
            return ResponseEntity.ok(animalService.updateMedicalDetailsOnly(id, request));
        }
        return ResponseEntity.ok(animalService.updateAnimal(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Supprimer un profil animal")
    public ResponseEntity<Void> deleteAnimal(
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole) {
        if (isVetRole(callerRole)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        animalService.deleteAnimal(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/photo")
    @Operation(summary = "Mettre à jour la photo d'un animal (base64)")
    public ResponseEntity<Map<String, Object>> updateAnimalPhoto(
            @PathVariable Long id,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestBody Map<String, String> payload) {
        if (isVetRole(callerRole)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        String base64Data = payload.get("base64Data");
        if (base64Data == null || base64Data.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", "base64Data obligatoire"));
        }
        String photoUrl = animalService.updateAnimalPhoto(id, base64Data);
        return ResponseEntity.ok(Map.of(
            "success", true,
            "photoUrl", photoUrl,
            "cleanUrl", photoUrl.split("#")[0]
        ));
    }

    @GetMapping("/check-microchip")
    @Operation(summary = "Vérifier si un numéro de puce existe déjà (US07 / I-CAD)")
    public ResponseEntity<Map<String, Boolean>> checkMicrochip(@RequestParam String microchipId) {
        boolean exists = animalService.microchipExists(microchipId);
        return ResponseEntity.ok(Map.of("exists", exists));
    }

    @GetMapping("/{id}/medical-history")
    @Operation(summary = "Consulter l'historique médical complet d'un animal (Consultations et Vaccins)")
    public ResponseEntity<Map<String, Object>> getMedicalHistory(
            @PathVariable Long id,
            @RequestAttribute(value = "callerUserId", required = false) Long callerUserId,
            @RequestAttribute(value = "callerRole", required = false) String callerRole,
            @RequestAttribute(value = "callerEmail", required = false) String callerEmail) {
        AnimalResponse animal = animalService.getAnimal(id);
        // Règle P01 : un vétérinaire doit disposer d'une autorisation d'accès active ;
        // un propriétaire ne peut consulter que le dossier d'un animal qui lui appartient ;
        // les rôles ADMINISTRATEUR / PHARMACIE sont exemptés.
        if (isVetRole(callerRole)) {
            vetAuthorizationService.enforceVetAccessIfVet(id, callerRole, callerUserId, callerEmail, false);
        } else if (!isOwnerSelfExempt(callerRole)) {
            if (callerUserId == null || !callerUserId.equals(animal.getOwnerId())) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
            }
        }
        List<MedicalRecordResponse> consultations = medicalRecordService.getMedicalRecordsByAnimal(id);
        List<VaccinationResponse> vaccinations = vaccinationService.getVaccinationsByAnimal(id);
        return ResponseEntity.ok(Map.of(
            "animalId", animal.getId(),
            "animalName", animal.getName(),
            "consultations", consultations,
            "vaccinations", vaccinations
        ));
    }

    @GetMapping("/{id}/eligibility")
    @Operation(summary = "Vérifier l'éligibilité médicale pour l'adoption")
    public ResponseEntity<Map<String, Object>> checkEligibility(@PathVariable Long id) {
        AnimalResponse animal = animalService.getAnimal(id);
        List<VaccinationResponse> vaccinations = vaccinationService.getVaccinationsByAnimal(id);
        List<String> reasons = new java.util.ArrayList<>();
        if (vaccinations.isEmpty()) {
            reasons.add("Aucun vaccin enregistré pour cet animal.");
        }
        boolean eligible = !vaccinations.isEmpty();
        return ResponseEntity.ok(Map.of(
            "animalId", animal.getId(),
            "eligible", eligible,
            "status", eligible ? "ELIGIBLE" : "NOT_ELIGIBLE",
            "reasons", reasons
        ));
    }

    /** Vrai si le rôle est un vétérinaire (règle d'autorisation dédiée). */
    private static boolean isVetRole(String role) {
        return role != null && "VETERINAIRE".equalsIgnoreCase(role.trim());
    }

    /** Vrai si le rôle est exempté de la contrainte « propriétaire = soi-même ». */
    private static boolean isOwnerSelfExempt(String role) {
        if (role == null) {
            return false;
        }
        String normalized = role.trim().toUpperCase();
        return "VETERINAIRE".equals(normalized)
                || "ADMINISTRATEUR".equals(normalized)
                || "PHARMACIE".equals(normalized);
    }

    /** Règle P02 : le numéro de puce, s'il est fourni, doit comporter exactement 15 chiffres. */
    private static void validerPuce(String microchipId) {
        if (microchipId == null || microchipId.isBlank()) {
            return;
        }
        if (!microchipId.trim().matches("\\d{15}")) {
            throw new IllegalArgumentException("Le numéro de puce doit contenir exactement 15 chiffres.");
        }
    }
}
