package com.medivet.config;

import com.medivet.authentification.user.model.Role;
import com.medivet.authentification.user.model.User;
import com.medivet.authentification.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AdminSeederTest {
    private final UserRepository repository = mock(UserRepository.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);
    private final ApplicationArguments args = mock(ApplicationArguments.class);

    private AdminSeeder seeder(boolean enabled) {
        return new AdminSeeder(repository, encoder, enabled, "admin@medivet.fr", "Admin@123",
                "Admin", "MediVet", "0000000000");
    }

    @Test
    void createsAdministrateurAccountWhenAbsent() {
        when(repository.findByEmailIgnoreCase("admin@medivet.fr")).thenReturn(Optional.empty());
        when(encoder.encode("Admin@123")).thenReturn("hashed-password");

        seeder(true).run(args);

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(repository).save(captor.capture());
        User saved = captor.getValue();
        assertEquals(Role.ADMINISTRATEUR, saved.getRole());
        assertEquals("admin@medivet.fr", saved.getEmail());
        assertEquals("hashed-password", saved.getMotDePasse());
    }

    @Test
    void doesNotDuplicateExistingAdministrateur() {
        User existing = new User();
        existing.setEmail("admin@medivet.fr");
        existing.setRole(Role.ADMINISTRATEUR);
        when(repository.findByEmailIgnoreCase("admin@medivet.fr")).thenReturn(Optional.of(existing));

        seeder(true).run(args);

        verify(repository, never()).save(any());
    }

    @Test
    void promotesExistingUserToAdministrateur() {
        User existing = new User();
        existing.setEmail("admin@medivet.fr");
        existing.setRole(Role.UTILISATEUR);
        when(repository.findByEmailIgnoreCase("admin@medivet.fr")).thenReturn(Optional.of(existing));

        seeder(true).run(args);

        assertEquals(Role.ADMINISTRATEUR, existing.getRole());
        verify(repository).save(existing);
    }

    @Test
    void skipsWhenDisabled() {
        seeder(false).run(args);

        verifyNoInteractions(repository);
    }
}
