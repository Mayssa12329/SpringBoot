package com.medivet.admin.service;

import com.medivet.admin.model.AdminAuditLog;
import com.medivet.admin.security.AdminIdentity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class AdminOrchestrationServiceAuditTest {
    private final AdminAuditService audit = mock(AdminAuditService.class);

    private MockRestServiceServer authServer;
    private RestClient authClient;
    private RestClient helpAnimalClient;
    private RestClient adoptionClient;
    private RestClient rescueClient;
    private RestClient notificationClient;

    @BeforeEach
    void setUp() {
        RestClient.Builder authBuilder = RestClient.builder().baseUrl("http://auth-service");
        authServer = MockRestServiceServer.bindTo(authBuilder).build();
        authClient = authBuilder.build();
        helpAnimalClient = RestClient.builder().baseUrl("http://helpanimal-service").build();
        adoptionClient = RestClient.builder().baseUrl("http://adoption-service").build();
        rescueClient = RestClient.builder().baseUrl("http://rescue-service").build();
        notificationClient = RestClient.builder().baseUrl("http://notification-service").build();
    }

    private AdminOrchestrationService service() {
        return new AdminOrchestrationService(authClient, helpAnimalClient, adoptionClient, rescueClient,
                notificationClient, audit, "internal-token", "notification-token");
    }

    private AdminAuditLog entry() {
        return new AdminAuditLog("ROLE_MODIFIE", "UTILISATEUR", 5L,
                1L, "admin@medivet.fr", "Nouveau rôle : GESTIONNAIRE");
    }

    @Test
    void sensitiveActionIsAuditedAsSucceeded() {
        AdminAuditLog entry = entry();
        when(audit.begin(any(), eq("ROLE_MODIFIE"), eq("UTILISATEUR"), eq(5L), anyString())).thenReturn(entry);
        authServer.expect(requestTo("http://auth-service/api/utilisateurs/5/role"))
                .andExpect(method(HttpMethod.PUT))
                .andRespond(withSuccess("{\"role\":\"GESTIONNAIRE\"}", MediaType.APPLICATION_JSON));

        Object result = service().updateUserRole(
                new AdminIdentity(1L, "admin@medivet.fr", "ADMINISTRATEUR"), "Bearer token", 5L, "GESTIONNAIRE");

        assertNotNull(result);
        authServer.verify();
        verify(audit).begin(any(), eq("ROLE_MODIFIE"), eq("UTILISATEUR"), eq(5L), contains("GESTIONNAIRE"));
        verify(audit).complete(entry, "SUCCEEDED", "Nouveau rôle : GESTIONNAIRE");
    }

    @Test
    void failedSensitiveActionIsAuditedAndMapsToBadGateway() {
        AdminAuditLog entry = entry();
        when(audit.begin(any(), eq("ROLE_MODIFIE"), eq("UTILISATEUR"), eq(5L), anyString())).thenReturn(entry);
        authServer.expect(requestTo("http://auth-service/api/utilisateurs/5/role"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class, () -> service().updateUserRole(
                new AdminIdentity(1L, "admin@medivet.fr", "ADMINISTRATEUR"), "Bearer token", 5L, "GESTIONNAIRE"));

        assertEquals(HttpStatus.BAD_GATEWAY, exception.getStatusCode());
        authServer.verify();
        verify(audit).complete(eq(entry), eq("FAILED"), anyString());
    }
}
