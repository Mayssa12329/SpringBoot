package com.medivet.admin.service;

import com.medivet.admin.model.AdminAuditLog;
import com.medivet.admin.repository.AdminAuditRepository;
import com.medivet.admin.security.AdminIdentity;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AdminAuditServiceTest {
    private final AdminAuditRepository repository = mock(AdminAuditRepository.class);
    private final AdminAuditService service = new AdminAuditService(repository);

    @Test
    void beginStartsAuditEntryForSensitiveAction() {
        when(repository.saveAndFlush(any(AdminAuditLog.class))).thenAnswer(i -> i.getArgument(0));

        AdminAuditLog log = service.begin(new AdminIdentity(1L, "admin@medivet.fr", "ADMINISTRATEUR"),
                "ROLE_MODIFIE", "UTILISATEUR", 5L, "Nouveau rôle : GESTIONNAIRE");

        assertEquals("STARTED", log.getOutcome());
        assertEquals("ROLE_MODIFIE", log.getAction());
        assertEquals("UTILISATEUR", log.getTargetType());
        assertEquals(5L, log.getTargetId());
        assertEquals(1L, log.getActorId());
        assertEquals("admin@medivet.fr", log.getActorEmail());
        verify(repository).saveAndFlush(any(AdminAuditLog.class));
    }

    @Test
    void completeRecordsOutcomeAndTruncatesDetails() {
        when(repository.save(any(AdminAuditLog.class))).thenAnswer(i -> i.getArgument(0));
        AdminAuditLog log = new AdminAuditLog("STATUT_SIGNALEMENT_MODIFIE", "SIGNALEMENT", 9L,
                2L, "mod@medivet.fr", "Mise à jour du statut");

        service.complete(log, "FAILED", "x".repeat(1500));

        assertEquals("FAILED", log.getOutcome());
        assertEquals(1000, log.getDetails().length());
        verify(repository).save(log);
    }

    @Test
    void latestReturnsMostRecentEntries() {
        AdminAuditLog entry = new AdminAuditLog("ANNONCE_MASQUEE", "ANNONCE", 3L,
                1L, "a@b.fr", "raison de masquage");
        when(repository.findTop500ByOrderByCreatedAtDesc()).thenReturn(List.of(entry));

        assertEquals(List.of(entry), service.latest());
    }
}
