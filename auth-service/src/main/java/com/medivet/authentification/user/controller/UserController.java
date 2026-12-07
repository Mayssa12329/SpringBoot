package com.medivet.authentification.user.controller;

import com.medivet.authentification.user.dto.AssignRoleRequest;
import com.medivet.authentification.user.dto.ChangePasswordRequest;
import com.medivet.authentification.user.dto.UpdateProfileRequest;
import com.medivet.authentification.user.model.Notification;
import com.medivet.authentification.user.model.User;
import com.medivet.authentification.user.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Controller pour les routes utilisateur (token JWT requis).
 * Relie les fonctionnalités Utilisateurs avec PetPass (animaux) et VetBooking (rendez-vous) via REST.
 */
@RestController
@RequestMapping("/api/utilisateurs")
@Tag(name = "1. Utilisateurs & Profils", description = "Gestion du profil, liaisons inter-services et administration (US03, US04)")
@SecurityRequirement(name = "BearerAuth")
public class UserController {

    private final UserService userService;

    @Value("${petpass.service.url:http://petpass-service:8082}")
    private String petpassServiceUrl;

    @Value("${vetbooking.service.url:http://vetbooking-service:8083}")
    private String vetbookingServiceUrl;

    @Autowired(required = false)
    private RestTemplate restTemplate;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    // ================================================================
    // Voir son propre profil (utilisateur connecté)
    // GET /api/utilisateurs/moi
    // Header requis : Authorization: Bearer <token>
    // ================================================================
    @GetMapping("/moi")
    @Operation(summary = "Consulter son propre profil (US03)", description = "Retourne les informations du compte utilisateur connecté via son JWT")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Profil utilisateur retourné"),
            @ApiResponse(responseCode = "401", description = "Non authentifié (Token JWT absent ou invalide)")
    })
    public ResponseEntity<User> monProfil(Authentication auth) {
        String email = auth.getName();
        User user = userService.getUtilisateurParEmail(email);
        return ResponseEntity.ok(user);
    }

    // ================================================================
    // Liaison PetPass : Voir les animaux de l'utilisateur connecté
    // GET /api/utilisateurs/moi/animaux
    // ================================================================
    @GetMapping("/moi/animaux")
    @Operation(summary = "Lister mes animaux enregistrés (Liaison PetPass)", description = "Récupère automatiquement la liste des animaux de l'utilisateur connecté sans passer d'ID")
    public ResponseEntity<List<Object>> mesAnimaux(Authentication auth, HttpServletRequest request) {
        String email = auth.getName();
        User user = userService.getUtilisateurParEmail(email);
        if (restTemplate != null && user != null) {
            try {
                HttpHeaders headers = new HttpHeaders();
                String authHeader = request.getHeader("Authorization");
                if (authHeader != null) {
                    headers.set("Authorization", authHeader);
                }
                HttpEntity<Void> entity = new HttpEntity<>(headers);
                ResponseEntity<Object[]> response = restTemplate.exchange(
                        petpassServiceUrl + "/api/v1/animals/owner/" + user.getId(),
                        HttpMethod.GET,
                        entity,
                        Object[].class
                );
                Object[] animals = response.getBody();
                return ResponseEntity.ok(animals != null ? Arrays.asList(animals) : Collections.emptyList());
            } catch (Exception e) {
                return ResponseEntity.ok(Collections.emptyList());
            }
        }
        return ResponseEntity.ok(Collections.emptyList());
    }

    // ================================================================
    // Liaison VetBooking : Voir les rendez-vous de l'utilisateur connecté
    // GET /api/utilisateurs/moi/rendez-vous
    // ================================================================
    @GetMapping("/moi/rendez-vous")
    @Operation(summary = "Lister mes rendez-vous (Liaison VetBooking)", description = "Récupère automatiquement l'historique des consultations prises par l'utilisateur connecté")
    public ResponseEntity<List<Object>> mesRendezVous(Authentication auth, HttpServletRequest request) {
        String email = auth.getName();
        User user = userService.getUtilisateurParEmail(email);
        if (restTemplate != null && user != null) {
            try {
                HttpHeaders headers = new HttpHeaders();
                String authHeader = request.getHeader("Authorization");
                if (authHeader != null) {
                    headers.set("Authorization", authHeader);
                }
                HttpEntity<Void> entity = new HttpEntity<>(headers);
                ResponseEntity<Object[]> response = restTemplate.exchange(
                        vetbookingServiceUrl + "/api/v1/appointments/owner/" + user.getId(),
                        HttpMethod.GET,
                        entity,
                        Object[].class
                );
                Object[] appointments = response.getBody();
                return ResponseEntity.ok(appointments != null ? Arrays.asList(appointments) : Collections.emptyList());
            } catch (Exception e) {
                return ResponseEntity.ok(Collections.emptyList());
            }
        }
        return ResponseEntity.ok(Collections.emptyList());
    }

    // ================================================================
    // Modifier son propre profil
    // PUT /api/utilisateurs/moi
    // ================================================================
    @PutMapping("/moi")
    @Operation(summary = "Modifier son profil (US03)", description = "Met à jour le nom, prénom, téléphone, adresse, email de l'utilisateur connecté")
    public ResponseEntity<User> modifierMonProfil(Authentication auth,
                                                  @Valid @RequestBody UpdateProfileRequest request) {
        String email = auth.getName();
        User updatedUser = userService.modifierProfil(email, request);
        return ResponseEntity.ok(updatedUser);
    }

    @PutMapping("/moi/avatar")
    @Operation(summary = "Mettre à jour l'avatar de l'utilisateur connecté (base64)")
    public ResponseEntity<User> modifierMonAvatar(Authentication auth, @RequestBody java.util.Map<String, String> body) {
        String email = auth.getName();
        String avatarUrl = body.get("avatarUrl");
        User updated = userService.modifierAvatar(email, avatarUrl);
        return ResponseEntity.ok(updated);
    }

    // ================================================================
    // Changer son mot de passe
    // PUT /api/utilisateurs/moi/mot-de-passe
    // ================================================================
    @PutMapping("/moi/mot-de-passe")
    @Operation(summary = "Changer son mot de passe", description = "Vérifie le mot de passe actuel et enregistre le nouveau en base de données")
    public ResponseEntity<String> changerMotDePasse(Authentication auth,
                                                    @Valid @RequestBody ChangePasswordRequest request) {
        String email = auth.getName();
        userService.changerMotDePasse(email, request);
        return ResponseEntity.ok("Mot de passe mis à jour avec succès !");
    }

    // ================================================================
    // Notifications de l'utilisateur connecté (US11, US17, US32, US52-US55)
    // ================================================================
    @GetMapping("/moi/notifications")
    @Operation(summary = "Lister les notifications de l'utilisateur connecté", description = "Retourne la liste des alertes et rappels métier selon le profil")
    public ResponseEntity<List<Notification>> mesNotifications(Authentication auth) {
        String email = auth.getName();
        return ResponseEntity.ok(userService.getNotificationsUtilisateur(email));
    }

    @PutMapping("/moi/notifications/{id}/lire")
    @Operation(summary = "Marquer une notification comme lue")
    public ResponseEntity<Void> marquerNotificationLue(Authentication auth, @PathVariable Long id) {
        String email = auth.getName();
        userService.marquerNotificationCommeLue(email, id);
        return ResponseEntity.ok().build();
    }

    @PutMapping("/moi/notifications/lire-tout")
    @Operation(summary = "Marquer toutes les notifications comme lues")
    public ResponseEntity<Void> marquerToutLu(Authentication auth) {
        String email = auth.getName();
        userService.marquerToutesNotificationsCommeLues(email);
        return ResponseEntity.ok().build();
    }

    // ================================================================
    // Liste publique (utilisateurs authentifiés) des vétérinaires actifs
    // GET /api/utilisateurs/veterinaires
    // ================================================================
    @GetMapping("/veterinaires")
    @Operation(summary = "Lister tous les vétérinaires disponibles", description = "Accessible à tout utilisateur authentifié pour choisir un praticien")
    public ResponseEntity<List<java.util.Map<String, Object>>> listerVeterinaires() {
        List<java.util.Map<String, Object>> vets = userService.getTousLesUtilisateurs().stream()
                .filter(u -> u.getRole() == com.medivet.authentification.user.model.Role.VETERINAIRE)
                .map(u -> {
                    java.util.Map<String, Object> m = new java.util.LinkedHashMap<>();
                    m.put("id", u.getId());
                    m.put("email", u.getEmail());
                    m.put("nom", u.getNom());
                    m.put("prenom", u.getPrenom());
                    m.put("telephone", u.getTelephone());
                    m.put("adresse", u.getAdresse());
                    m.put("avatarUrl", u.getAvatarUrl());
                    return m;
                })
                .toList();
        return ResponseEntity.ok(vets);
    }

    // ================================================================
    // Liste publique (utilisateurs authentifiés) des propriétaires actifs
    // GET /api/utilisateurs/proprietaires
    // ================================================================
    @GetMapping("/proprietaires")
    @Operation(summary = "Lister tous les propriétaires disponibles", description = "Accessible à tout utilisateur authentifié (ex: vétérinaire demandant un accès PetPass)")
    public ResponseEntity<List<java.util.Map<String, Object>>> listerProprietaires() {
        List<java.util.Map<String, Object>> owners = userService.getTousLesUtilisateurs().stream()
                .filter(u -> u.getRole() == com.medivet.authentification.user.model.Role.UTILISATEUR)
                .map(u -> {
                    String prenom = u.getPrenom() != null ? u.getPrenom() : "";
                    String nom = u.getNom() != null ? u.getNom() : "";
                    java.util.Map<String, Object> m = new java.util.LinkedHashMap<>();
                    m.put("id", u.getId());
                    m.put("email", u.getEmail());
                    m.put("nom", nom);
                    m.put("prenom", prenom);
                    m.put("nomComplet", (prenom + " " + nom).trim());
                    m.put("telephone", u.getTelephone());
                    m.put("adresse", u.getAdresse());
                    m.put("avatarUrl", u.getAvatarUrl());
                    return m;
                })
                .toList();
        return ResponseEntity.ok(owners);
    }

    // ================================================================
    // Liaison inter-services : résoudre le nom de plusieurs utilisateurs
    // GET /api/utilisateurs/profils?ids=1,2,3
    // ================================================================
    @GetMapping("/profils")
    @Operation(summary = "Récupérer les profils publics de plusieurs utilisateurs (liaison inter-services)",
            description = "Renvoie l'identifiant, le nom complet et la photo des utilisateurs demandés. Utilisé par PetPass pour afficher le propriétaire d'un animal sans logique côté client.")
    public ResponseEntity<List<java.util.Map<String, Object>>> profilsParIds(
            @RequestParam(name = "ids", required = false) List<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return ResponseEntity.ok(Collections.emptyList());
        }
        List<java.util.Map<String, Object>> profils = ids.stream()
                .distinct()
                .map(userService::getUtilisateurParId)
                .filter(java.util.Objects::nonNull)
                .map(u -> {
                    String prenom = u.getPrenom() != null ? u.getPrenom() : "";
                    String nom = u.getNom() != null ? u.getNom() : "";
                    java.util.Map<String, Object> m = new java.util.LinkedHashMap<>();
                    m.put("id", u.getId());
                    m.put("nom", nom);
                    m.put("prenom", prenom);
                    m.put("email", u.getEmail());
                    m.put("nomComplet", (prenom + " " + nom).trim());
                    m.put("adresse", u.getAdresse());
                    m.put("avatarUrl", u.getAvatarUrl());
                    m.put("role", u.getRole() != null ? u.getRole().name() : null);
                    return m;
                })
                .toList();
        return ResponseEntity.ok(profils);
    }

    // ================================================================
    // ADMIN : Lister tous les utilisateurs (US04)
    // GET /api/utilisateurs
    // ================================================================
    @GetMapping
    @PreAuthorize("hasRole('ADMINISTRATEUR')")
    @Operation(summary = "Lister tous les utilisateurs (Admin)", description = "Accessible uniquement par un utilisateur ayant le rôle ADMINISTRATEUR")
    public ResponseEntity<List<User>> listerTous() {
        return ResponseEntity.ok(userService.getTousLesUtilisateurs());
    }

    @GetMapping("/{id}/justificatif-professionnel")
    @PreAuthorize("hasRole('ADMINISTRATEUR')")
    @Operation(summary = "Télécharger un justificatif professionnel (Admin)")
    public ResponseEntity<Resource> justificatifProfessionnel(@PathVariable Long id) {
        Resource document = userService.getProfessionalDocument(id);
        String filename = document.getFilename() == null ? "justificatif" : document.getFilename();
        MediaType mediaType = MediaTypeFactory.getMediaType(document)
                .orElse(MediaType.APPLICATION_OCTET_STREAM);
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(filename).build().toString())
                .body(document);
    }

    // ================================================================
    // ADMIN : Voir les demandes professionnelles en attente (US04)
    // GET /api/utilisateurs/en-attente-validation
    // ================================================================
    @GetMapping("/en-attente-validation")
    @PreAuthorize("hasRole('ADMINISTRATEUR')")
    @Operation(summary = "Consulter les candidatures professionnelles en attente (Admin)")
    public ResponseEntity<List<User>> demandesProfessionnellesEnAttente() {
        return ResponseEntity.ok(userService.getDemandesProfessionnellesEnAttente());
    }

    // ================================================================
    // ADMIN : Attribuer un rôle à un utilisateur (US04)
    // PUT /api/utilisateurs/{id}/role
    // ================================================================
    @PutMapping("/{id}/role")
    @PreAuthorize("hasRole('ADMINISTRATEUR')")
    @Operation(summary = "Attribuer un rôle à un utilisateur (Admin)", description = "Permet à l'admin de promouvoir un utilisateur (ex: valider le rôle VETERINAIRE)")
    public ResponseEntity<String> attribuerRole(@PathVariable Long id,
                                                 @Valid @RequestBody AssignRoleRequest request) {
        userService.attribuerRole(id, request);
        return ResponseEntity.ok("Rôle mis à jour avec succès !");
    }

    // ================================================================
    // ADMIN : Supprimer un utilisateur (US04)
    // DELETE /api/utilisateurs/{id}
    // ================================================================
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMINISTRATEUR')")
    @Operation(summary = "Supprimer un utilisateur (Admin)", description = "Supprime définitivement un compte utilisateur")
    public ResponseEntity<String> supprimerUtilisateur(@PathVariable Long id) {
        userService.supprimerUtilisateur(id);
        return ResponseEntity.ok("Utilisateur supprimé avec succès !");
    }
}
