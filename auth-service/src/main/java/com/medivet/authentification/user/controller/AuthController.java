package com.medivet.authentification.user.controller;

import com.medivet.authentification.user.dto.*;
import com.medivet.authentification.user.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * Controller pour les routes d'authentification (sans token requis).
 */
@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "1. Authentification & Accès", description = "Inscription, connexion JWT et gestion des identifiants (US01, US02, US05)")
public class AuthController {

    private final UserService userService;

    public AuthController(UserService userService) {
        this.userService = userService;
    }

    // ================================================================
    // US01 - Créer un compte utilisateur normal
    // POST /api/auth/inscription
    // ================================================================
    @PostMapping("/inscription")
    @Operation(summary = "Créer un compte propriétaire (US01)", description = "Inscrit un nouvel utilisateur propriétaire d'animaux")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Compte créé avec succès"),
            @ApiResponse(responseCode = "400", description = "Données de formulaire invalides"),
            @ApiResponse(responseCode = "409", description = "Un compte avec cet email existe déjà")
    })
    public ResponseEntity<String> inscription(@Valid @RequestBody RegisterRequest request) {
        userService.inscrire(request);
        return ResponseEntity.status(HttpStatus.CREATED).body("Compte créé avec succès !");
    }

    // ================================================================
    // Inscription professionnelle vétérinaire/pharmacie (multipart/form-data)
    // POST /api/v1/auth/inscription-pro
    // ================================================================
    @PostMapping(value = "/inscription-pro", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Inscription professionnelle (vétérinaire ou pharmacie)",
            description = "Enregistre le rôle demandé et le justificatif en attente de validation administrative.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Inscription réussie en attente de validation admin"),
            @ApiResponse(responseCode = "400", description = "Justificatif manquant ou formulaire invalide"),
            @ApiResponse(responseCode = "409", description = "Email déjà existant")
    })
    public ResponseEntity<String> inscriptionProfessionnelle(
            @RequestParam("nom") String nom,
            @RequestParam("prenom") String prenom,
            @RequestParam("email") String email,
            @RequestParam("motDePasse") String motDePasse,
            @RequestParam("telephone") String telephone,
            @RequestParam(value = "adresse", required = false) String adresse,
            @RequestParam(value = "roleDemande", required = false) String roleDemande,
            @RequestParam(value = "justificatif", required = false) MultipartFile justificatif,
            @RequestParam(value = "diplome", required = false) MultipartFile diplome) {
        String requestedRole = roleDemande == null || roleDemande.isBlank() ? "VETERINAIRE" : roleDemande;
        MultipartFile document = justificatif != null ? justificatif : diplome;
        userService.inscrireProfessionnel(
                nom, prenom, email, motDePasse, telephone, adresse, requestedRole, document);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body("Votre demande professionnelle a été enregistrée. Le compte restera en attente de validation administrative.");
    }

    // ================================================================
    // US02 - Se connecter (page commune : utilisateur, vétérinaire, admin)
    // POST /api/auth/connexion
    // ================================================================
    @PostMapping("/connexion")
    @Operation(summary = "Se connecter et obtenir un Token JWT (US02)", description = "Authentification commune pour propriétaires, vétérinaires et admins")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Authentification réussie, token JWT retourné"),
            @ApiResponse(responseCode = "401", description = "Identifiants invalides (email ou mot de passe incorrect)")
    })
    public ResponseEntity<LoginResponse> connexion(@Valid @RequestBody LoginRequest request) {
        LoginResponse response = userService.connecter(request);
        return ResponseEntity.ok(response);
    }

    // ================================================================
    // US02 - Connexion ou Inscription via Google OAuth
    // POST /api/auth/google
    // ================================================================
    @PostMapping("/google")
    @Operation(summary = "Connexion ou inscription automatique via compte Google (US02)")
    public ResponseEntity<LoginResponse> connexionGoogle(@Valid @RequestBody GoogleLoginRequest request) {
        LoginResponse response = userService.connecterGoogle(request);
        return ResponseEntity.ok(response);
    }

    // ================================================================
    // US05 - Demander la réinitialisation du mot de passe (étape 1)
    // ================================================================
    @PostMapping("/mot-de-passe-oublie")
    @Operation(summary = "Demander la réinitialisation du mot de passe (US05)", description = "Génère un token de réinitialisation temporaire")
    public ResponseEntity<String> motDePasseOublie(@Valid @RequestBody ForgotPasswordRequest request) {
        String token = userService.demanderReinitialisationMotDePasse(request);

        if (token != null) {
            return ResponseEntity.ok("Token de réinitialisation : " + token);
        } else {
            return ResponseEntity.ok("Si un compte existe avec cet email, un token a été généré.");
        }
    }

    // ================================================================
    // US05 - Réinitialiser le mot de passe (étape 2)
    // ================================================================
    @PostMapping("/reinitialiser-mot-de-passe")
    @Operation(summary = "Définir un nouveau mot de passe avec le token (US05)", description = "Valide le token et met à jour le mot de passe")
    public ResponseEntity<String> reinitialiserMotDePasse(@Valid @RequestBody ResetPasswordRequest request) {
        userService.reinitialiserMotDePasse(request);
        return ResponseEntity.ok("Mot de passe réinitialisé avec succès !");
    }
}
