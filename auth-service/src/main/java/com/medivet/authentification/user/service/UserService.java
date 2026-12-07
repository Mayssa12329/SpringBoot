package com.medivet.authentification.user.service;

import com.medivet.authentification.exception.*;
import com.medivet.authentification.security.JwtUtil;
import com.medivet.authentification.user.dto.*;
import com.medivet.authentification.user.model.Notification;
import com.medivet.authentification.user.model.ProfessionalValidationStatus;
import com.medivet.authentification.user.model.Role;
import com.medivet.authentification.user.model.User;
import com.medivet.authentification.user.repository.NotificationRepository;
import com.medivet.authentification.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Service contenant toute la logique métier liée aux utilisateurs.
 * Les controllers appellent ce service, qui lui-même appelle le repository.
 */
@Service
public class UserService {

    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;
    private final Path professionalDocumentsDirectory;

    @Autowired
    public UserService(UserRepository userRepository,
                       NotificationRepository notificationRepository,
                       PasswordEncoder passwordEncoder,
                       JwtUtil jwtUtil,
                       @Value("${medivet.uploads.professional-documents:uploads/professional-documents}") String uploadDirectory) {
        this.userRepository = userRepository;
        this.notificationRepository = notificationRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
        this.professionalDocumentsDirectory = Paths.get(uploadDirectory).toAbsolutePath().normalize();
    }

    public UserService(UserRepository userRepository,
                       NotificationRepository notificationRepository,
                       PasswordEncoder passwordEncoder,
                       JwtUtil jwtUtil) {
        this(userRepository, notificationRepository, passwordEncoder, jwtUtil,
                "uploads/professional-documents");
    }

    // ================================================================
    // US01 - Créer un compte utilisateur (propriétaire ou pharmacie)
    // ================================================================
    public void inscrire(RegisterRequest request) {
        String email = request.getEmail() != null ? request.getEmail().trim().toLowerCase() : "";
        if (userRepository.findByEmailIgnoreCase(email).isPresent()) {
            throw new UserAlreadyExistsException("Un compte avec cet email existe déjà : " + email);
        }

        User user = new User();
        user.setEmail(email);
        user.setRole(resolveRegistrationRole(request.getRole()));
        user.setDemandeVeterinaire(false);
        user.setRoleDemande(null);
        user.setStatutValidationProfessionnelle(ProfessionalValidationStatus.NON_REQUISE);

        user.setNom(request.getNom() != null ? request.getNom().trim() : "");
        user.setPrenom(request.getPrenom() != null ? request.getPrenom().trim() : "");
        user.setTelephone(request.getTelephone() != null ? request.getTelephone().trim() : "");
        user.setAdresse(request.getAdresse() != null ? request.getAdresse().trim() : null);
        user.setMotDePasse(passwordEncoder.encode(request.getMotDePasse()));

        userRepository.save(user);
    }

    private Role resolveRegistrationRole(String requestedRole) {
        String normalized = requestedRole == null ? "UTILISATEUR" : requestedRole.trim().toUpperCase();
        if ("VETERINAIRE".equals(normalized) || "VET".equals(normalized)
                || "PHARMACIE".equals(normalized) || "PHARMACIEN".equals(normalized)) {
            throw new IllegalArgumentException(
                    "Une inscription professionnelle avec justificatif est obligatoire pour ce rôle.");
        }
        if (!"UTILISATEUR".equals(normalized) && !"PARTICULIER".equals(normalized)
                && !"PROPRIETAIRE".equals(normalized)) {
            throw new IllegalArgumentException("Le rôle demandé n'est pas autorisé à l'inscription.");
        }
        return Role.UTILISATEUR;
    }

    // ================================================================
    // Inscription professionnelle (vétérinaire ou pharmacie) en attente de validation.
    // ================================================================
    public void inscrireProfessionnel(String nom, String prenom, String email,
                                     String motDePasse, String telephone,
                                     MultipartFile diplome) {
        inscrireProfessionnel(nom, prenom, email, motDePasse, telephone,
                null, Role.VETERINAIRE.name(), diplome);
    }

    @Transactional
    public void inscrireProfessionnel(String nom, String prenom, String email,
                                     String motDePasse, String telephone, String adresse,
                                     String roleDemande, MultipartFile justificatif) {
        String cleanEmail = email != null ? email.trim().toLowerCase() : "";
        if (userRepository.findByEmailIgnoreCase(cleanEmail).isPresent()) {
            throw new UserAlreadyExistsException("Un compte existe déjà avec cet email : " + cleanEmail);
        }

        Role requestedRole = resolveProfessionalRole(roleDemande);
        validateProfessionalFields(nom, prenom, cleanEmail, motDePasse, telephone);
        String fileName = storeProfessionalDocument(justificatif);

        User user = new User();
        user.setEmail(cleanEmail);
        user.setNom(nom.trim());
        user.setPrenom(prenom.trim());
        user.setTelephone(telephone.trim());
        user.setAdresse(adresse != null && !adresse.isBlank() ? adresse.trim() : null);
        user.setMotDePasse(passwordEncoder.encode(motDePasse));
        user.setRole(Role.UTILISATEUR);
        user.setRoleDemande(requestedRole);
        user.setStatutValidationProfessionnelle(ProfessionalValidationStatus.EN_ATTENTE);
        user.setDemandeVeterinaire(true);
        user.setJustificatifProfessionnel(fileName);

        try {
            User saved = userRepository.save(user);
            String documentUrl = "/api/utilisateurs/" + saved.getId() + "/justificatif-professionnel";
            saved.setDiplomeUrl(documentUrl);
            userRepository.save(saved);
        } catch (RuntimeException error) {
            deleteProfessionalDocument(fileName);
            throw error;
        }
    }

    private Role resolveProfessionalRole(String value) {
        String normalized = value == null ? "" : value.trim().toUpperCase();
        return switch (normalized) {
            case "VETERINAIRE", "VET" -> Role.VETERINAIRE;
            case "PHARMACIE", "PHARMACIEN" -> Role.PHARMACIE;
            default -> throw new IllegalArgumentException(
                    "Le type de compte professionnel doit être VETERINAIRE ou PHARMACIE.");
        };
    }

    private void validateProfessionalFields(String nom, String prenom, String email,
                                            String motDePasse, String telephone) {
        if (nom == null || nom.isBlank() || prenom == null || prenom.isBlank()
                || email == null || email.isBlank() || telephone == null || telephone.isBlank()) {
            throw new IllegalArgumentException("Le nom, prénom, email et téléphone sont obligatoires.");
        }
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new IllegalArgumentException("Le format de l'adresse email est invalide.");
        }
        if (motDePasse == null || motDePasse.length() < 6) {
            throw new IllegalArgumentException("Le mot de passe doit avoir au moins 6 caractères.");
        }
    }

    private String storeProfessionalDocument(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Un justificatif professionnel est obligatoire.");
        }
        if (file.getSize() > 10L * 1024 * 1024) {
            throw new IllegalArgumentException("Le justificatif ne peut pas dépasser 10 Mo.");
        }

        String originalName = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String extension = originalName.lastIndexOf('.') >= 0
                ? originalName.substring(originalName.lastIndexOf('.')).toLowerCase()
                : "";
        if (!List.of(".pdf", ".png", ".jpg", ".jpeg").contains(extension)) {
            throw new IllegalArgumentException("Format refusé. Utilisez un fichier PDF, PNG ou JPEG.");
        }
        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank()
                && !List.of("application/pdf", "image/png", "image/jpeg", "application/octet-stream")
                        .contains(contentType.toLowerCase())) {
            throw new IllegalArgumentException("Le justificatif doit être un PDF, PNG ou JPEG.");
        }

        String fileName = UUID.randomUUID() + extension;
        try {
            Files.createDirectories(professionalDocumentsDirectory);
            Path destination = professionalDocumentsDirectory.resolve(fileName).normalize();
            Files.copy(file.getInputStream(), destination);
            return fileName;
        } catch (IOException e) {
            throw new FileStorageException("Erreur lors de l'enregistrement du justificatif professionnel.", e);
        }
    }

    private void deleteProfessionalDocument(String fileName) {
        try {
            Files.deleteIfExists(professionalDocumentsDirectory.resolve(fileName).normalize());
        } catch (IOException ignored) {
            // Suppression best-effort après l'échec de la persistance PostgreSQL.
        }
    }

    public Resource getProfessionalDocument(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new UserNotFoundException("Utilisateur non trouvé avec l'ID : " + userId));
        String fileName = user.getJustificatifProfessionnel();
        Path documentDirectory = professionalDocumentsDirectory;
        if ((fileName == null || fileName.isBlank())
                && user.getDiplomeUrl() != null
                && user.getDiplomeUrl().startsWith("/uploads/diplomes/")) {
            fileName = user.getDiplomeUrl().substring("/uploads/diplomes/".length());
            documentDirectory = Paths.get("uploads/diplomes").toAbsolutePath().normalize();
        }
        if (fileName == null || fileName.isBlank()) {
            throw new UserNotFoundException("Aucun justificatif professionnel n'est enregistré pour ce compte.");
        }

        Path document = documentDirectory.resolve(fileName).normalize();
        if (!document.startsWith(documentDirectory) || !Files.isRegularFile(document)) {
            throw new UserNotFoundException("Le justificatif professionnel est introuvable.");
        }
        return new FileSystemResource(document);
    }

    private void verifierCompteValide(User user) {
        if (user.getStatutValidationProfessionnelle() == ProfessionalValidationStatus.EN_ATTENTE
                || (Boolean.TRUE.equals(user.getDemandeVeterinaire())
                    && user.getRole() != Role.VETERINAIRE && user.getRole() != Role.PHARMACIE)) {
            throw new PendingApprovalException(
                "Votre demande professionnelle est en attente de validation par un administrateur."
            );
        }
    }

    // ================================================================
    // US02 - Se connecter (Tous utilisateurs : normal, pro, admin)
    // ================================================================
    public LoginResponse connecter(LoginRequest request) {
        String email = request.getEmail() != null ? request.getEmail().trim().toLowerCase() : "";
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new InvalidCredentialsException("Email ou mot de passe incorrect"));

        boolean motDePasseCorrect = passwordEncoder.matches(request.getMotDePasse(), user.getMotDePasse());
        if (!motDePasseCorrect) {
            throw new InvalidCredentialsException("Email ou mot de passe incorrect");
        }

        verifierCompteValide(user);

        String token = jwtUtil.genererToken(user.getEmail(), user.getRole().name(), user.getId());

        return new LoginResponse(
                user.getId(),
                token,
                user.getEmail(),
                user.getRole().name(),
                user.getNom(),
                user.getPrenom(),
                user.getDemandeVeterinaire(),
                user.getDiplomeUrl(),
                user.getAvatarUrl(),
                user.getAdresse()
        );
    }

    // ================================================================
    // US02 - Connexion / Inscription via Google OAuth
    // ================================================================
    public LoginResponse connecterGoogle(GoogleLoginRequest request) {
        String email = request.getEmail();
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("L'adresse email Google est requise");
        }

        User user = userRepository.findByEmailIgnoreCase(email.trim().toLowerCase()).orElseGet(() -> {
            User newUser = new User();
            newUser.setEmail(email.trim().toLowerCase());
            newUser.setNom(request.getNom() != null && !request.getNom().isBlank() ? request.getNom() : "Google");
            newUser.setPrenom(request.getPrenom() != null && !request.getPrenom().isBlank() ? request.getPrenom() : "Utilisateur");
            newUser.setMotDePasse(passwordEncoder.encode(UUID.randomUUID().toString()));
            newUser.setTelephone(request.getTelephone() != null ? request.getTelephone() : "");
            newUser.setRole(Role.UTILISATEUR);
            newUser.setDemandeVeterinaire(false);
            return userRepository.save(newUser);
        });

        verifierCompteValide(user);

        String token = jwtUtil.genererToken(user.getEmail(), user.getRole().name(), user.getId());

        return new LoginResponse(
                user.getId(),
                token,
                user.getEmail(),
                user.getRole().name(),
                user.getNom(),
                user.getPrenom(),
                user.getDemandeVeterinaire(),
                user.getDiplomeUrl(),
                user.getAvatarUrl(),
                user.getAdresse()
        );
    }

    // ================================================================
    // US03 - Modifier son profil
    // ================================================================
    public User modifierProfil(String emailConnecte, UpdateProfileRequest request) {
        User user = userRepository.findByEmailIgnoreCase(emailConnecte)
                .orElseGet(() -> userRepository.findByEmail(emailConnecte)
                        .orElseThrow(() -> new UserNotFoundException("Utilisateur non trouvé avec l'email : " + emailConnecte)));

        if (request.getNom() != null && !request.getNom().trim().isEmpty()) {
            user.setNom(request.getNom().trim());
        }
        if (request.getPrenom() != null && !request.getPrenom().trim().isEmpty()) {
            user.setPrenom(request.getPrenom().trim());
        }
        if (request.getTelephone() != null) {
            user.setTelephone(request.getTelephone().trim());
        }
        if (request.getAdresse() != null) {
            user.setAdresse(request.getAdresse().trim());
        }
        if (request.getAvatarUrl() != null && !request.getAvatarUrl().trim().isEmpty()) {
            user.setAvatarUrl(request.getAvatarUrl().trim());
        }

        if (request.getEmail() != null && !request.getEmail().trim().isEmpty()) {
            String newEmail = request.getEmail().trim().toLowerCase();
            if (!newEmail.equalsIgnoreCase(user.getEmail())) {
                if (userRepository.existsByEmailIgnoreCase(newEmail)) {
                    throw new UserAlreadyExistsException("Cet email est déjà utilisé par un autre compte : " + newEmail);
                }
                user.setEmail(newEmail);
            }
        }

        return userRepository.save(user);
    }

    public User modifierAvatar(String emailConnecte, String avatarUrl) {
        User user = userRepository.findByEmailIgnoreCase(emailConnecte)
                .orElseGet(() -> userRepository.findByEmail(emailConnecte)
                        .orElseThrow(() -> new UserNotFoundException("Utilisateur non trouvé avec l'email : " + emailConnecte)));
        user.setAvatarUrl(avatarUrl != null ? avatarUrl.trim() : null);
        return userRepository.save(user);
    }

    // ================================================================
    // Changer son mot de passe
    // ================================================================
    public void changerMotDePasse(String emailConnecte, ChangePasswordRequest request) {
        User user = userRepository.findByEmailIgnoreCase(emailConnecte)
                .orElseGet(() -> userRepository.findByEmail(emailConnecte)
                        .orElseThrow(() -> new UserNotFoundException("Utilisateur non trouvé avec l'email : " + emailConnecte)));

        if (!passwordEncoder.matches(request.getAncienMotDePasse(), user.getMotDePasse())) {
            throw new InvalidCredentialsException("Le mot de passe actuel est incorrect.");
        }

        user.setMotDePasse(passwordEncoder.encode(request.getNouveauMotDePasse()));
        userRepository.save(user);
    }

    // ================================================================
    // US04 - Attribuer des rôles (ADMIN seulement)
    // ================================================================
    public void attribuerRole(Long userId, AssignRoleRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new UserNotFoundException("Utilisateur non trouvé avec l'ID : " + userId));

        Role newRole = request.getRole();
        boolean pending = user.getStatutValidationProfessionnelle() == ProfessionalValidationStatus.EN_ATTENTE
                || Boolean.TRUE.equals(user.getDemandeVeterinaire());
        if (pending) {
            Role requestedRole = user.getRoleDemande();
            if (requestedRole == null && Boolean.TRUE.equals(user.getDemandeVeterinaire())) {
                requestedRole = Role.VETERINAIRE;
            }
            if (newRole == Role.UTILISATEUR) {
                user.setStatutValidationProfessionnelle(ProfessionalValidationStatus.REFUSEE);
            } else if (newRole == requestedRole) {
                user.setStatutValidationProfessionnelle(ProfessionalValidationStatus.APPROUVEE);
                user.setRoleDemande(requestedRole);
            } else {
                throw new IllegalArgumentException(
                        "La décision doit approuver le rôle demandé ou refuser la candidature.");
            }
            user.setDemandeVeterinaire(false);
        } else {
            user.setRole(newRole);
            if (newRole == Role.VETERINAIRE || newRole == Role.PHARMACIE) {
                user.setRoleDemande(newRole);
                user.setStatutValidationProfessionnelle(ProfessionalValidationStatus.APPROUVEE);
            } else {
                user.setRoleDemande(null);
                user.setStatutValidationProfessionnelle(ProfessionalValidationStatus.NON_REQUISE);
            }
        }
        user.setRole(newRole);
        userRepository.save(user);
    }

    // ================================================================
    // US05 - Récupérer son mot de passe
    // ================================================================
    public String demanderReinitialisationMotDePasse(ForgotPasswordRequest request) {
        String email = request.getEmail() != null ? request.getEmail().trim().toLowerCase() : "";
        if (email.isEmpty()) {
            return null;
        }
        return userRepository.findByEmailIgnoreCase(email)
                .or(() -> userRepository.findByEmail(email))
                .map(user -> {
                    String token = UUID.randomUUID().toString();
                    user.setTokenReinitialisationMotDePasse(token);
                    user.setExpirationTokenReinitialisation(LocalDateTime.now().plusHours(1));
                    userRepository.save(user);
                    return token;
                })
                .orElse(null);
    }

    public void reinitialiserMotDePasse(ResetPasswordRequest request) {
        String token = request.getToken() != null ? request.getToken().trim() : "";
        if (token.isEmpty()) {
            throw new InvalidTokenException("Token de réinitialisation invalide ou déjà utilisé");
        }
        User user = userRepository.findByTokenReinitialisationMotDePasse(token)
                .orElseThrow(() -> new InvalidTokenException("Token de réinitialisation invalide ou déjà utilisé"));

        if (user.getExpirationTokenReinitialisation() == null
                || user.getExpirationTokenReinitialisation().isBefore(LocalDateTime.now())) {
            throw new InvalidTokenException("Le token de réinitialisation a expiré. Veuillez refaire une demande.");
        }

        user.setMotDePasse(passwordEncoder.encode(request.getNouveauMotDePasse()));
        user.setTokenReinitialisationMotDePasse(null);
        user.setExpirationTokenReinitialisation(null);

        userRepository.save(user);
    }

    // ================================================================
    // Utilitaires de recherche & Administration
    // ================================================================
    public User getUtilisateurParEmail(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseGet(() -> userRepository.findByEmail(email)
                        .orElseThrow(() -> new UserNotFoundException("Utilisateur non trouvé avec l'email : " + email)));
    }

    public List<User> getTousLesUtilisateurs() {
        return userRepository.findAll();
    }

    /** Récupère un utilisateur par son identifiant, ou null s'il n'existe pas. */
    public User getUtilisateurParId(Long id) {
        if (id == null) {
            return null;
        }
        return userRepository.findById(id).orElse(null);
    }

    public List<User> getDemandesProfessionnellesEnAttente() {
        return userRepository.findAll().stream()
                .filter(u -> u.getStatutValidationProfessionnelle() == ProfessionalValidationStatus.EN_ATTENTE
                        || (Boolean.TRUE.equals(u.getDemandeVeterinaire())
                            && u.getRole() != Role.VETERINAIRE && u.getRole() != Role.PHARMACIE))
                .toList();
    }

    public List<User> getDemandesVeterinairesEnAttente() {
        return getDemandesProfessionnellesEnAttente();
    }

    public void supprimerUtilisateur(Long id) {
        if (!userRepository.existsById(id)) {
            throw new UserNotFoundException("Utilisateur non trouvé avec l'ID : " + id);
        }
        userRepository.deleteById(id);
    }

    // ================================================================
    // Epic E10 - Notifications (US52 à US55 / RM14)
    // ================================================================
    public List<Notification> getNotificationsUtilisateur(String emailConnecte) {
        User user = getUtilisateurParEmail(emailConnecte);
        return notificationRepository.findByUserIdOrderByDateCreationDesc(user.getId());
    }

    public void marquerNotificationCommeLue(String emailConnecte, Long notificationId) {
        User user = getUtilisateurParEmail(emailConnecte);
        notificationRepository.findById(notificationId).ifPresent(n -> {
            if (n.getUserId().equals(user.getId())) {
                n.setLu(true);
                notificationRepository.save(n);
            }
        });
    }

    public void marquerToutesNotificationsCommeLues(String emailConnecte) {
        User user = getUtilisateurParEmail(emailConnecte);
        List<Notification> notifs = notificationRepository.findByUserIdOrderByDateCreationDesc(user.getId());
        for (Notification n : notifs) {
            n.setLu(true);
        }
        notificationRepository.saveAll(notifs);
    }
}
