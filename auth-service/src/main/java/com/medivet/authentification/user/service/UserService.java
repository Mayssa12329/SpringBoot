package com.medivet.authentification.user.service;

import com.medivet.authentification.exception.*;
import com.medivet.authentification.security.JwtUtil;
import com.medivet.authentification.user.dto.*;
import com.medivet.authentification.user.model.Notification;
import com.medivet.authentification.user.model.Role;
import com.medivet.authentification.user.model.User;
import com.medivet.authentification.user.repository.NotificationRepository;
import com.medivet.authentification.user.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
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

    private static final String UPLOAD_DIR = "uploads/diplomes";

    public UserService(UserRepository userRepository,
                       NotificationRepository notificationRepository,
                       PasswordEncoder passwordEncoder,
                       JwtUtil jwtUtil) {
        this.userRepository = userRepository;
        this.notificationRepository = notificationRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
    }

    // ================================================================
    // US01 - Créer un compte utilisateur normal (propriétaire d'animaux)
    // ================================================================
    public void inscrire(RegisterRequest request) {
        String email = request.getEmail() != null ? request.getEmail().trim().toLowerCase() : "";
        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null) {
            user = new User();
            user.setEmail(email);
            user.setRole(Role.UTILISATEUR);
            user.setDemandeVeterinaire(false);
        }

        user.setNom(request.getNom() != null ? request.getNom().trim() : "");
        user.setPrenom(request.getPrenom() != null ? request.getPrenom().trim() : "");
        user.setTelephone(request.getTelephone() != null ? request.getTelephone().trim() : "");
        user.setAdresse(request.getAdresse() != null ? request.getAdresse().trim() : user.getAdresse());
        user.setMotDePasse(passwordEncoder.encode(request.getMotDePasse()));

        userRepository.save(user);
    }

    // ================================================================
    // US01 - Inscription professionnelle (Vétérinaire avec Diplôme)
    // Règle métier : l'utilisateur s'inscrit, téléverse son diplôme,
    // commence comme simple UTILISATEUR en attendant la validation de l'Admin.
    // ================================================================
    public void inscrireProfessionnel(String nom, String prenom, String email,
                                     String motDePasse, String telephone,
                                     MultipartFile diplome) {
        String cleanEmail = email != null ? email.trim().toLowerCase() : "";
        User user = userRepository.findByEmailIgnoreCase(cleanEmail).orElse(null);
        if (user == null) {
            user = new User();
            user.setEmail(cleanEmail);
            user.setRole(Role.UTILISATEUR);
        }

        if (diplome == null || diplome.isEmpty()) {
            throw new IllegalArgumentException("Le diplôme ou justificatif professionnel est obligatoire");
        }

        String diplomeUrl = enregistrerFichierDiplome(diplome);

        user.setNom(nom != null ? nom.trim() : "");
        user.setPrenom(prenom != null ? prenom.trim() : "");
        user.setTelephone(telephone != null ? telephone.trim() : "");
        user.setMotDePasse(passwordEncoder.encode(motDePasse));
        // Commence comme simple UTILISATEUR selon la spécification
        user.setRole(Role.UTILISATEUR);
        user.setDemandeVeterinaire(true); // En attente de validation
        user.setDiplomeUrl(diplomeUrl);

        userRepository.save(user);
    }

    private String enregistrerFichierDiplome(MultipartFile file) {
        try {
            Path repertoire = Paths.get(UPLOAD_DIR);
            if (!Files.exists(repertoire)) {
                Files.createDirectories(repertoire);
            }

            // Générer un nom de fichier unique et sécurisé
            String extension = "";
            String nomOriginal = file.getOriginalFilename();
            if (nomOriginal != null && nomOriginal.contains(".")) {
                extension = nomOriginal.substring(nomOriginal.lastIndexOf("."));
            }
            String nomFichierUnique = UUID.randomUUID().toString() + extension;

            Path cheminComplet = repertoire.resolve(nomFichierUnique);
            Files.copy(file.getInputStream(), cheminComplet, StandardCopyOption.REPLACE_EXISTING);

            return "/uploads/diplomes/" + nomFichierUnique;
        } catch (IOException e) {
            throw new FileStorageException("Erreur lors de l'enregistrement du diplôme : " + e.getMessage(), e);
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

        String token = jwtUtil.genererToken(user.getEmail());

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

        User user = userRepository.findByEmail(email).orElseGet(() -> {
            User newUser = new User();
            newUser.setEmail(email);
            newUser.setNom(request.getNom() != null && !request.getNom().isBlank() ? request.getNom() : "Google");
            newUser.setPrenom(request.getPrenom() != null && !request.getPrenom().isBlank() ? request.getPrenom() : "Utilisateur");
            newUser.setMotDePasse(passwordEncoder.encode(UUID.randomUUID().toString()));
            newUser.setTelephone(request.getTelephone() != null ? request.getTelephone() : "");
            newUser.setRole(Role.UTILISATEUR);
            newUser.setDemandeVeterinaire(false);
            return userRepository.save(newUser);
        });

        String token = jwtUtil.genererToken(user.getEmail());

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

        user.setRole(request.getRole());
        // Si l'admin valide le rôle VETERINAIRE, la demande est marquée traitée
        if (request.getRole() == Role.VETERINAIRE) {
            user.setDemandeVeterinaire(false);
        }
        userRepository.save(user);
    }

    // ================================================================
    // US05 - Récupérer son mot de passe
    // ================================================================
    public String demanderReinitialisationMotDePasse(ForgotPasswordRequest request) {
        return userRepository.findByEmail(request.getEmail())
                .map(user -> {
            String token = UUID.randomUUID().toString();
            user.setTokenReinitialisationMotDePasse(token);
            user.setExpirationTokenReinitialisation(LocalDateTime.now().plusHours(1));
            userRepository.save(user);
            return token;
        }).orElse(null);
    }

    public void reinitialiserMotDePasse(ResetPasswordRequest request) {
        User user = userRepository.findByTokenReinitialisationMotDePasse(request.getToken())
                .orElseThrow(() -> new InvalidTokenException("Token de réinitialisation invalide ou déjà utilisé"));

        if (user.getExpirationTokenReinitialisation().isBefore(LocalDateTime.now())) {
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

    public List<User> getDemandesVeterinairesEnAttente() {
        return userRepository.findAll().stream()
                .filter(u -> Boolean.TRUE.equals(u.getDemandeVeterinaire()) && u.getRole() != Role.VETERINAIRE)
                .toList();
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
