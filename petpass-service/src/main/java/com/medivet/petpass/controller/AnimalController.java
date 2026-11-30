package com.medivet.petpass.controller;

import com.medivet.petpass.dto.request.AnimalRequest;
import com.medivet.petpass.dto.response.AnimalResponse;
import com.medivet.petpass.dto.response.MedicalRecordResponse;
import com.medivet.petpass.dto.response.VaccinationResponse;
import com.medivet.petpass.service.AnimalService;
import com.medivet.petpass.service.MedicalRecordService;
import com.medivet.petpass.service.VaccinationService;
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

    @GetMapping
    @Operation(summary = "Lister tous les animaux (Usage administratif)")
    public ResponseEntity<List<AnimalResponse>> getAllAnimals() {
        return ResponseEntity.ok(animalService.getAllAnimals());
    }

    @GetMapping("/my-pets")
    @Operation(summary = "Lister les animaux d'un propriétaire donné (US07)")
    public ResponseEntity<List<AnimalResponse>> getMyPets(
            @RequestParam(required = false) Long ownerId,
            @RequestHeader(value = "X-User-Id", required = false) Long headerOwnerId) {
        Long targetOwnerId = ownerId != null ? ownerId : headerOwnerId;
        if (targetOwnerId != null) {
            List<AnimalResponse> ownerPets = animalService.getAnimalsByOwner(targetOwnerId);
            if (!ownerPets.isEmpty()) {
                return ResponseEntity.ok(ownerPets);
            }
        }
        return ResponseEntity.ok(animalService.getAllAnimals());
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
    @Operation(summary = "Créer un nouveau profil animal (US07)")
    public ResponseEntity<AnimalResponse> createAnimal(
            @RequestHeader(value = "X-User-Id", required = false) Long headerOwnerId,
            @RequestBody AnimalRequest request) {
        if (request.getOwnerId() == null && headerOwnerId != null) {
            request.setOwnerId(headerOwnerId);
        }
        if (request.getOwnerId() == null) {
            request.setOwnerId(7L);
        }
        AnimalResponse created = animalService.createAnimal(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Mettre à jour un profil animal existant")
    public ResponseEntity<AnimalResponse> updateAnimal(
            @PathVariable Long id,
            @Valid @RequestBody AnimalRequest request) {
        return ResponseEntity.ok(animalService.updateAnimal(id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Supprimer un profil animal")
    public ResponseEntity<Void> deleteAnimal(@PathVariable Long id) {
        animalService.deleteAnimal(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/photo")
    @Operation(summary = "Mettre à jour la photo d'un animal (base64)")
    public ResponseEntity<Map<String, Object>> updateAnimalPhoto(
            @PathVariable Long id,
            @RequestBody Map<String, String> payload) {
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
            @RequestParam(required = false, defaultValue = "false") boolean isVet) {
        AnimalResponse animal = animalService.getAnimal(id);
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
}
