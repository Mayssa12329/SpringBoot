package com.medivet.admin.service;

import com.medivet.admin.dto.AdminCollection;
import com.medivet.admin.dto.AdminNotificationStats;
import com.medivet.admin.dto.AdminOverview;
import com.medivet.admin.dto.RescueDashboardResponse;
import com.medivet.admin.model.AdminAuditLog;
import com.medivet.admin.security.AdminIdentity;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

@Service
public class AdminOrchestrationService {
    private final RestClient authClient;
    private final RestClient helpAnimalClient;
    private final RestClient adoptionClient;
    private final RestClient rescueClient;
    private final RestClient notificationClient;
    private final AdminAuditService audit;
    private final String adoptionInternalToken;
    private final String notificationInternalToken;

    public AdminOrchestrationService(@Qualifier("authServiceClient") RestClient authClient,
                                     @Qualifier("helpAnimalClient") RestClient helpAnimalClient,
                                     @Qualifier("adoptionClient") RestClient adoptionClient,
                                     @Qualifier("rescueClient") RestClient rescueClient,
                                     @Qualifier("notificationClient") RestClient notificationClient,
                                     AdminAuditService audit,
                                     @Value("${services.adoption.internal-token:local-admin-service-token}") String adoptionInternalToken,
                                     @Value("${services.notification.internal-token:local-notification-service-token}") String notificationInternalToken) {
        this.authClient = authClient;
        this.helpAnimalClient = helpAnimalClient;
        this.adoptionClient = adoptionClient;
        this.rescueClient = rescueClient;
        this.notificationClient = notificationClient;
        this.audit = audit;
        this.adoptionInternalToken = adoptionInternalToken;
        this.notificationInternalToken = notificationInternalToken;
    }

    public AdminOverview overview(String authorization) {
        RescueDashboardResponse rescueDashboard = rescueDashboard();
        return new AdminOverview(
                collection(authClient, "/api/utilisateurs", authorization),
                collection(helpAnimalClient, "/api/v1/admin/reports/dashboard", authorization),
                rescueDashboard == null
                        ? unavailableCollection()
                        : collection(rescueDashboard.missions()),
                rescueDashboard == null
                        ? unavailableCollection()
                        : collection(rescueDashboard.missionEvents()),
                collection(adoptionClient, "/api/v1/admin/annonces", null, adoptionInternalToken),
                collection(adoptionClient, "/api/v1/admin/candidatures", null, adoptionInternalToken),
                new AdminCollection<>(castAudit(audit.latest()), true),
                notificationStats());
    }

    public AdminCollection<Object> users(String authorization) {
        return collection(authClient, "/api/utilisateurs", authorization);
    }

    public AdminCollection<Object> reports(String authorization) {
        return collection(helpAnimalClient, "/api/v1/admin/reports/dashboard", authorization);
    }

    public AdminCollection<Object> announcements(String authorization) {
        return collection(adoptionClient, "/api/v1/admin/annonces", null, adoptionInternalToken);
    }

    public List<AdminAuditLog> auditLogs() {
        return audit.latest();
    }

    public Object updateUserRole(AdminIdentity actor, String authorization, Long userId, String role) {
        return updateUserRole(actor, authorization, userId, role, null);
    }

    public Object updateUserRole(AdminIdentity actor, String authorization, Long userId, String role, String reason) {
        String cleanReason = reason != null ? reason.trim() : "";
        String details = cleanReason.isEmpty()
                ? "Nouveau rôle : " + role
                : "Nouveau rôle : " + role + " — Motif : " + cleanReason;
        return audited(actor, "ROLE_MODIFIE", "UTILISATEUR", userId, details,
                () -> exchange(authClient, HttpMethod.PUT, "/api/utilisateurs/" + userId + "/role",
                        authorization, Map.of("role", role), null));
    }

    public Object updateReportStatus(AdminIdentity actor, String authorization, Long reportId,
                                     Map<String, String> payload) {
        return audited(actor, "STATUT_SIGNALEMENT_MODIFIE", "SIGNALEMENT", reportId,
                "Mise à jour du statut", () -> exchange(helpAnimalClient, HttpMethod.PATCH,
                        "/api/v1/reports/" + reportId + "/status", authorization, payload, null));
    }

    public Object hideReport(AdminIdentity actor, String authorization, Long reportId, String reason) {
        return audited(actor, "SIGNALEMENT_MASQUE", "SIGNALEMENT", reportId, reason,
                () -> exchange(helpAnimalClient, HttpMethod.PATCH,
                        "/api/v1/admin/reports/" + reportId + "/hide", authorization,
                        Map.of("reason", reason), null));
    }

    public Object hideAnnouncement(AdminIdentity actor, Long announcementId, String reason) {
        return audited(actor, "ANNONCE_MASQUEE", "ANNONCE", announcementId, reason,
                () -> exchange(adoptionClient, HttpMethod.PATCH,
                        "/api/v1/admin/annonces/" + announcementId + "/hide", null,
                        Map.of("reason", reason, "actorId", actor.id()), adoptionInternalToken));
    }

    public Object decideCandidature(AdminIdentity actor, String authorization, Long candidatureId, String statut, String commentaire) {
        String cleanStatut = statut == null ? "" : statut.trim().toUpperCase();
        if (!cleanStatut.equals("ACCEPTEE") && !cleanStatut.equals("REFUSEE")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Décision invalide : ACCEPTEE ou REFUSEE attendu");
        }
        String cleanComment = commentaire == null ? "" : commentaire.trim();
        String details = "Décision : " + cleanStatut
                + (cleanComment.isEmpty() ? "" : " — Motif : " + cleanComment);
        return audited(actor, "CANDIDATURE_DECIDEE", "CANDIDATURE", candidatureId, details,
                () -> exchange(adoptionClient, HttpMethod.PATCH,
                        "/api/v1/admin/candidatures/" + candidatureId + "/decision", authorization,
                        Map.of("statut", cleanStatut, "commentaire", cleanComment, "actorId", actor.id()),
                        adoptionInternalToken));
    }

    private Object audited(AdminIdentity actor, String action, String targetType,
                           Long targetId, String details, Supplier<Object> operation) {
        AdminAuditLog entry = audit.begin(actor, action, targetType, targetId, details);
        try {
            Object result = operation.get();
            audit.complete(entry, "SUCCEEDED", details);
            return result;
        } catch (RuntimeException exception) {
            audit.complete(entry, "FAILED", exception.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Le service métier n'a pas pu appliquer l'action", exception);
        }
    }

    private AdminCollection<Object> collection(RestClient client, String path, String authorization) {
        return collection(client, path, authorization, null);
    }

    private AdminCollection<Object> collection(RestClient client, String path,
                                               String authorization, String internalToken) {
        try {
            RestClient.RequestHeadersSpec<?> request = client.get().uri(path);
            if (authorization != null) {
                request.header("Authorization", authorization);
            }
            if (internalToken != null) {
                request.header("X-Admin-Internal-Token", internalToken);
            }
            Object[] body = request.retrieve().body(Object[].class);
            List<Object> items = body == null ? List.of()
                    : Arrays.stream(body).map(this::redactSensitiveFields).toList();
            return new AdminCollection<>(items, true);
        } catch (RuntimeException exception) {
            return new AdminCollection<>(List.of(), false);
        }
    }

    private RescueDashboardResponse rescueDashboard() {
        try {
            return rescueClient.get()
                    .uri("/api/v1/admin/dashboard")
                    .header("X-Admin-Internal-Token", adoptionInternalToken)
                    .retrieve()
                    .body(RescueDashboardResponse.class);
        } catch (RuntimeException exception) {
            return null;
        }
    }

    private AdminNotificationStats notificationStats() {
        try {
            NotificationStatsPayload payload = notificationClient.get()
                    .uri("/api/v1/notifications/stats")
                    .header("X-Notification-Token", notificationInternalToken)
                    .retrieve()
                    .body(NotificationStatsPayload.class);
            if (payload == null) {
                return new AdminNotificationStats(0, 0, 0, false);
            }
            return new AdminNotificationStats(payload.total(), payload.read(), payload.unread(), true);
        } catch (RuntimeException exception) {
            return new AdminNotificationStats(0, 0, 0, false);
        }
    }

    private record NotificationStatsPayload(long total, long read, long unread) {
    }

    private AdminCollection<Object> collection(List<Map<String, Object>> items) {
        return new AdminCollection<>(items == null ? List.of()
                : items.stream().map(this::redactSensitiveFields).toList(), true);
    }

    private AdminCollection<Object> unavailableCollection() {
        return new AdminCollection<>(List.of(), false);
    }

    private Object exchange(RestClient client, HttpMethod method, String path, String authorization,
                            Object body, String internalToken) {
        RestClient.RequestBodySpec request = client.method(method).uri(path);
        if (authorization != null) {
            request.header("Authorization", authorization);
        }
        if (internalToken != null) {
            request.header("X-Admin-Internal-Token", internalToken);
        }
        RestClient.RequestBodySpec withBody = request.body(body);
        // Les services métier répondent soit en JSON, soit en texte brut (ex. auth-service :
        // ResponseEntity<String> "Rôle mis à jour avec succès !"). On lit donc la réponse selon
        // son Content-Type pour éviter l'échec "no suitable HttpMessageConverter ... text/plain".
        return withBody.exchange((req, res) -> {
            if (res.getStatusCode().isError()) {
                throw new ResponseStatusException(res.getStatusCode(),
                        "Le service métier a répondu " + res.getStatusCode());
            }
            MediaType contentType = res.getHeaders().getContentType();
            if (contentType != null && contentType.isCompatibleWith(MediaType.APPLICATION_JSON)) {
                return redactSensitiveFields(res.bodyTo(Object.class));
            }
            return new String(res.getBody().readAllBytes(), StandardCharsets.UTF_8);
        });
    }

    private Object redactSensitiveFields(Object value) {
        if (value instanceof Map<?, ?> source) {
            Map<String, Object> safe = new LinkedHashMap<>();
            source.forEach((key, item) -> {
                String normalized = String.valueOf(key).toLowerCase();
                if (!normalized.contains("password") && !normalized.contains("motdepasse")
                        && !normalized.contains("tokenreinitialisation")) {
                    safe.put(String.valueOf(key), redactSensitiveFields(item));
                }
            });
            return safe;
        }
        if (value instanceof List<?> list) {
            return list.stream().map(this::redactSensitiveFields).toList();
        }
        return value;
    }

    private List<Object> castAudit(List<AdminAuditLog> logs) {
        return logs.stream().map(log -> (Object) log).toList();
    }
}
