package com.medivet.petpass.controller;

import com.medivet.petpass.dto.request.VetAuthorizationRequest;
import com.medivet.petpass.dto.response.VetAuthorizationResponse;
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
 * REST Controller pour la gestion des autorisations vétérinaires (PetPass -
 * US12).
 */
@RestController
@RequestMapping("/api/v1/animals/{animalId}/authorizations")
@CrossOrigin(origins = "*")
@Tag(name = "PetPass - Autorisations Vétérinaires", description = "Contrôle d'accès des praticiens au carnet de santé de l'animal")
public class VetAuthorizationController {

    @Autowired
    private VetAuthorizationService vetAuthorizationService;

    @GetMapping
    @Operation(summary = "Lister les vétérinaires autorisés pour cet animal (US12)")
    public ResponseEntity<List<VetAuthorizationResponse>> getAuthorizations(@PathVariable Long animalId) {
        return ResponseEntity.ok(vetAuthorizationService.getAuthorizationsByAnimal(animalId));
    }

    @PostMapping
    @Operation(summary = "Accorder un accès à un vétérinaire (US12)")
    public ResponseEntity<VetAuthorizationResponse> grantAccess(
            @PathVariable Long animalId,
            @Valid @RequestBody VetAuthorizationRequest request) {
        VetAuthorizationResponse created = vetAuthorizationService.grantAccess(animalId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Révoquer l'accès d'un vétérinaire (US12)")
    public ResponseEntity<Void> revokeAccess(
            @PathVariable Long animalId,
            @PathVariable Long id) {
        vetAuthorizationService.revokeAccess(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/check")
    @Operation(summary = "Vérifier si un vétérinaire est autorisé (US12)")
    public ResponseEntity<Map<String, Object>> checkAuthorization(
            @PathVariable(required = false) Long animalId,
            @RequestParam Long vetId,
            @RequestParam(required = false) String vetEmail) {
        var active = vetAuthorizationService.findActiveAuthorizationForVet(animalId, vetId, vetEmail);
        boolean authorized = active.isPresent();
        String scope = active.map(a -> a.getAccessScope() != null ? a.getAccessScope() : "FULL_ACCESS").orElse("NONE");
        return ResponseEntity.ok(Map.of("authorized", authorized, "accessScope", scope));
    }
}
