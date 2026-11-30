package com.medivet.config;

import com.medivet.authentification.user.model.Role;
import com.medivet.authentification.user.model.User;
import com.medivet.authentification.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Initialise un compte administrateur au démarrage de l'auth-service afin de
 * pouvoir se connecter et accéder aux pages d'administration.
 *
 * Le seed est idempotent : si le compte existe déjà, il n'est pas recréé ; s'il
 * existe sans le rôle ADMINISTRATEUR, il est promu. Identifiants configurables
 * via les propriétés medivet.seed.admin.* (variables d'environnement).
 */
@Component
public class AdminSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminSeeder.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    private final boolean enabled;
    private final String email;
    private final String password;
    private final String nom;
    private final String prenom;
    private final String telephone;

    public AdminSeeder(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       @Value("${medivet.seed.admin.enabled:true}") boolean enabled,
                       @Value("${medivet.seed.admin.email:admin@medivet.fr}") String email,
                       @Value("${medivet.seed.admin.password:Admin@123}") String password,
                       @Value("${medivet.seed.admin.nom:Admin}") String nom,
                       @Value("${medivet.seed.admin.prenom:MediVet}") String prenom,
                       @Value("${medivet.seed.admin.telephone:0000000000}") String telephone) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.enabled = enabled;
        this.email = email;
        this.password = password;
        this.nom = nom;
        this.prenom = prenom;
        this.telephone = telephone;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!enabled) {
            log.info("Seed du compte administrateur désactivé (medivet.seed.admin.enabled=false)");
            return;
        }

        String cleanEmail = email == null ? "" : email.trim().toLowerCase();
        if (cleanEmail.isEmpty()) {
            log.warn("Seed admin ignoré : aucun email configuré (medivet.seed.admin.email)");
            return;
        }

        User existing = userRepository.findByEmailIgnoreCase(cleanEmail).orElse(null);
        if (existing != null) {
            if (existing.getRole() != Role.ADMINISTRATEUR) {
                existing.setRole(Role.ADMINISTRATEUR);
                userRepository.save(existing);
                log.info("Compte {} promu ADMINISTRATEUR", cleanEmail);
            } else {
                log.info("Compte administrateur déjà présent : {}", cleanEmail);
            }
            return;
        }

        User admin = new User();
        admin.setNom(nom);
        admin.setPrenom(prenom);
        admin.setEmail(cleanEmail);
        admin.setTelephone(telephone);
        admin.setMotDePasse(passwordEncoder.encode(password));
        admin.setRole(Role.ADMINISTRATEUR);
        admin.setDemandeVeterinaire(false);
        userRepository.save(admin);

        log.info("Compte administrateur créé : {} (mot de passe configurable via MEDIVET_SEED_ADMIN_PASSWORD)",
                cleanEmail);
    }
}
