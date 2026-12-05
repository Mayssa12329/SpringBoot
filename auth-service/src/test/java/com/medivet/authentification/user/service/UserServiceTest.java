package com.medivet.authentification.user.service;

import com.medivet.authentification.exception.PendingApprovalException;
import com.medivet.authentification.security.JwtUtil;
import com.medivet.authentification.user.dto.AssignRoleRequest;
import com.medivet.authentification.user.dto.LoginRequest;
import com.medivet.authentification.user.dto.LoginResponse;
import com.medivet.authentification.user.dto.RegisterRequest;
import com.medivet.authentification.user.model.ProfessionalValidationStatus;
import com.medivet.authentification.user.model.Role;
import com.medivet.authentification.user.model.User;
import com.medivet.authentification.user.repository.NotificationRepository;
import com.medivet.authentification.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private JwtUtil jwtUtil;

    @TempDir
    private Path uploadDirectory;

    private PasswordEncoder passwordEncoder;
    private UserService userService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        userService = new UserService(
                userRepository, notificationRepository, passwordEncoder, jwtUtil, uploadDirectory.toString());
    }

    @Test
    void vetCannotLoginBeforeAdminApprovalAndCanLoginAfterApproval() {
        User pendingVet = new User();
        pendingVet.setEmail("vet.pending@medivet.test");
        pendingVet.setNom("Martin");
        pendingVet.setPrenom("Claire");
        pendingVet.setTelephone("0600000001");
        pendingVet.setMotDePasse(passwordEncoder.encode("Secret123!"));
        pendingVet.setRole(Role.UTILISATEUR);
        pendingVet.setDemandeVeterinaire(true);

        when(userRepository.findByEmailIgnoreCase("vet.pending@medivet.test"))
                .thenReturn(Optional.of(pendingVet));
        when(userRepository.findById(1L)).thenReturn(Optional.of(pendingVet));

        LoginRequest loginRequest = new LoginRequest();
        loginRequest.setEmail("vet.pending@medivet.test");
        loginRequest.setMotDePasse("Secret123!");

        assertThrows(PendingApprovalException.class, () -> userService.connecter(loginRequest));
        verify(jwtUtil, never()).genererToken(any(), any(), any());

        AssignRoleRequest approveReq = new AssignRoleRequest();
        approveReq.setRole(Role.VETERINAIRE);
        userService.attribuerRole(1L, approveReq);

        assertEquals(Role.VETERINAIRE, pendingVet.getRole());
        assertFalse(pendingVet.getDemandeVeterinaire());

        when(jwtUtil.genererToken(any(), any(), any())).thenReturn("jwt-vet-token");
        LoginResponse response = userService.connecter(loginRequest);

        assertEquals("jwt-vet-token", response.getToken());
        assertEquals("VETERINAIRE", response.getRole());
    }

    @Test
    void inscrireProfessionnelSetsPendingVeterinarianFlag() {
        when(userRepository.findByEmailIgnoreCase("newvet@medivet.test")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        MockMultipartFile diplome = new MockMultipartFile(
                "diplome", "diplome.png", "image/png", new byte[]{1, 2, 3, 4}
        );

        userService.inscrireProfessionnel("Dupont", "Marc", "newvet@medivet.test", "Secret123!", "0600000002", diplome);

        verify(userRepository, atLeastOnce()).save(argThat(saved ->
                saved.getRole() == Role.UTILISATEUR
                        && Boolean.TRUE.equals(saved.getDemandeVeterinaire())
                        && saved.getRoleDemande() == Role.VETERINAIRE
                        && saved.getStatutValidationProfessionnelle().name().equals("EN_ATTENTE")
                        && saved.getDiplomeUrl() != null
        ));
    }

    @Test
    void pharmacistRegistrationStaysPendingUntilAdminApproval() {
        when(userRepository.findByEmailIgnoreCase("pharma@medivet.test")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        MockMultipartFile proof = new MockMultipartFile(
                "justificatif", "licence.pdf", "application/pdf", new byte[]{1, 2, 3, 4}
        );

        userService.inscrireProfessionnel(
                "Pharma", "Claire", "pharma@medivet.test", "Secret123!", "0600000003",
                "Paris", "PHARMACIE", proof);

        verify(userRepository, atLeastOnce()).save(argThat(saved ->
                saved.getRole() == Role.UTILISATEUR
                        && saved.getRoleDemande() == Role.PHARMACIE
                        && saved.getStatutValidationProfessionnelle().name().equals("EN_ATTENTE")
                        && Boolean.TRUE.equals(saved.getDemandeVeterinaire())
                        && saved.getAdresse().equals("Paris")));
    }

    @Test
    void publicRegistrationCannotGrantProfessionalRoleImmediately() {
        RegisterRequest request = new RegisterRequest();
        request.setNom("Pharma");
        request.setPrenom("Claire");
        request.setEmail("pharma@medivet.test");
        request.setMotDePasse("Secret123!");
        request.setTelephone("0600000003");
        request.setRole("PHARMACIE");

        assertThrows(IllegalArgumentException.class, () -> userService.inscrire(request));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void pharmacistNeedsApprovalAndAdminCanApproveOrRejectTheRequestedRole() {
        User pendingPharmacist = new User();
        pendingPharmacist.setEmail("pharma.pending@medivet.test");
        pendingPharmacist.setNom("Pharma");
        pendingPharmacist.setPrenom("Claire");
        pendingPharmacist.setTelephone("0600000004");
        pendingPharmacist.setMotDePasse(passwordEncoder.encode("Secret123!"));
        pendingPharmacist.setRole(Role.UTILISATEUR);
        pendingPharmacist.setRoleDemande(Role.PHARMACIE);
        pendingPharmacist.setStatutValidationProfessionnelle(ProfessionalValidationStatus.EN_ATTENTE);
        pendingPharmacist.setDemandeVeterinaire(true);

        when(userRepository.findByEmailIgnoreCase("pharma.pending@medivet.test"))
                .thenReturn(Optional.of(pendingPharmacist));
        when(userRepository.findById(10L)).thenReturn(Optional.of(pendingPharmacist));
        LoginRequest loginRequest = new LoginRequest();
        loginRequest.setEmail("pharma.pending@medivet.test");
        loginRequest.setMotDePasse("Secret123!");

        assertThrows(PendingApprovalException.class, () -> userService.connecter(loginRequest));
        verify(jwtUtil, never()).genererToken(any(), any(), any());

        AssignRoleRequest approve = new AssignRoleRequest();
        approve.setRole(Role.PHARMACIE);
        userService.attribuerRole(10L, approve);

        assertEquals(Role.PHARMACIE, pendingPharmacist.getRole());
        assertEquals(ProfessionalValidationStatus.APPROUVEE,
                pendingPharmacist.getStatutValidationProfessionnelle());
        assertFalse(pendingPharmacist.getDemandeVeterinaire());

        User rejectedPharmacist = new User();
        rejectedPharmacist.setRole(Role.UTILISATEUR);
        rejectedPharmacist.setRoleDemande(Role.PHARMACIE);
        rejectedPharmacist.setStatutValidationProfessionnelle(ProfessionalValidationStatus.EN_ATTENTE);
        rejectedPharmacist.setDemandeVeterinaire(true);
        when(userRepository.findById(11L)).thenReturn(Optional.of(rejectedPharmacist));
        AssignRoleRequest reject = new AssignRoleRequest();
        reject.setRole(Role.UTILISATEUR);
        userService.attribuerRole(11L, reject);

        assertEquals(Role.UTILISATEUR, rejectedPharmacist.getRole());
        assertEquals(ProfessionalValidationStatus.REFUSEE,
                rejectedPharmacist.getStatutValidationProfessionnelle());
        assertFalse(rejectedPharmacist.getDemandeVeterinaire());
    }
}
