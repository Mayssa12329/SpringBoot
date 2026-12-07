package com.medivet.petpass.service;

import com.medivet.petpass.dto.PetPassMapper;
import com.medivet.petpass.dto.request.VetAuthorizationRequest;
import com.medivet.petpass.dto.response.VetAuthorizationResponse;
import com.medivet.petpass.exception.ResourceNotFoundException;
import com.medivet.petpass.model.VetAuthorization;
import com.medivet.petpass.repository.AnimalRepository;
import com.medivet.petpass.repository.VetAuthorizationRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Service pour la gestion des autorisations d'accès vétérinaires (US12).
 */
@Service
@Transactional(readOnly = true)
public class VetAuthorizationService {

    @Autowired
    private VetAuthorizationRepository vetAuthorizationRepository;

    @Autowired
    private AnimalRepository animalRepository;

    @Autowired
    private PetPassMapper mapper;

    public List<VetAuthorizationResponse> getAuthorizationsByAnimal(Long animalId) {
        if (!animalRepository.existsById(animalId)) {
            throw new ResourceNotFoundException("Animal introuvable avec l'identifiant : " + animalId);
        }
        return vetAuthorizationRepository.findByAnimalId(animalId).stream()
                .map(mapper::toVetAuthorizationResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public VetAuthorizationResponse grantAccess(Long animalId, VetAuthorizationRequest request) {
        if (!animalRepository.existsById(animalId)) {
            throw new ResourceNotFoundException("Animal introuvable avec l'identifiant : " + animalId);
        }
        if (request.getExpiryDate() == null) {
            throw new IllegalArgumentException("La date d'expiration est obligatoire.");
        }
        if (request.getExpiryDate().isBefore(LocalDate.now())) {
            throw new IllegalArgumentException("La date d'expiration doit être aujourd'hui ou dans le futur.");
        }
        VetAuthorization auth = mapper.toVetAuthorizationEntity(request);
        auth.setAnimalId(animalId);
        if (auth.getGrantedDate() == null) {
            auth.setGrantedDate(LocalDate.now());
        }
        VetAuthorization saved = vetAuthorizationRepository.save(auth);
        return mapper.toVetAuthorizationResponse(saved);
    }

    @Transactional
    public void revokeAccess(Long authorizationId) {
        VetAuthorization auth = vetAuthorizationRepository.findById(authorizationId)
                .orElseThrow(() -> new ResourceNotFoundException("Autorisation introuvable avec l'identifiant : " + authorizationId));
        auth.setStatus("Révoqué");
        vetAuthorizationRepository.save(auth);
    }

    public boolean isEffectiveActive(VetAuthorization auth) {
        if (auth == null) return false;
        String status = auth.getStatus() != null ? auth.getStatus().trim().toLowerCase() : "actif";
        if (status.contains("voqu") || "revoked".equals(status) || "pending".equals(status) || "en_attente".equals(status)) {
            return false;
        }
        return auth.getExpiryDate() == null || !auth.getExpiryDate().isBefore(LocalDate.now());
    }

    public Optional<VetAuthorization> findActiveAuthorizationForVet(Long animalId, Long vetId, String vetEmail) {
        return vetAuthorizationRepository.findByAnimalId(animalId).stream()
                .filter(this::isEffectiveActive)
                .filter(auth -> {
                    boolean idMatch = vetId != null && vetId.equals(auth.getVeterinarianId());
                    boolean emailMatch = vetEmail != null && !vetEmail.isBlank()
                            && auth.getVeterinarianEmail() != null
                            && vetEmail.trim().equalsIgnoreCase(auth.getVeterinarianEmail().trim());
                    return idMatch || emailMatch;
                })
                .findFirst();
    }

    public void enforceVetAccessIfVet(Long animalId, String callerRole, Long callerUserId, String callerEmail, boolean requireWrite) {
        if (callerRole == null || !"VETERINAIRE".equalsIgnoreCase(callerRole.trim())) {
            return;
        }
        String resolvedEmail = callerEmail;
        if (resolvedEmail == null || resolvedEmail.isBlank()) {
            var authCtx = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            if (authCtx != null && authCtx.getName() != null && !"anonymousUser".equals(authCtx.getName())) {
                resolvedEmail = authCtx.getName();
            }
        }
        VetAuthorization activeAuth = findActiveAuthorizationForVet(animalId, callerUserId, resolvedEmail)
                .orElseThrow(() -> new AccessDeniedException(
                        "Accès refusé : votre autorisation d'accès à cet animal est inexistante, révoquée ou expirée."));
        if (requireWrite) {
            String scope = activeAuth.getAccessScope() != null ? activeAuth.getAccessScope().trim().toUpperCase() : "FULL_ACCESS";
            if (!"FULL_ACCESS".equals(scope)) {
                throw new AccessDeniedException(
                        "Accès en lecture seule : le propriétaire ne vous a pas autorisé à ajouter ou modifier des actes médicaux.");
            }
        }
    }

    public boolean isVetAuthorized(Long animalId, Long veterinarianId) {
        return findActiveAuthorizationForVet(animalId, veterinarianId, null).isPresent();
    }

    // ── Méthodes de compatibilité inter-services (Entity) ───────────────────
    // Utilisées par VetBooking (AppointmentService)
    public Optional<VetAuthorization> getAuthorizationById(Long id) {
        return vetAuthorizationRepository.findById(id);
    }

    @Transactional
    public VetAuthorization grantAccess(Long animalId, VetAuthorization authorization) {
        authorization.setAnimalId(animalId);
        return vetAuthorizationRepository.save(authorization);
    }
}
