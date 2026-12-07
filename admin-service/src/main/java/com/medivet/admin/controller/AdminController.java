package com.medivet.admin.controller;

import com.medivet.admin.dto.*;
import com.medivet.admin.model.AdminAuditLog;
import com.medivet.admin.security.AdminIdentity;
import com.medivet.admin.service.AdminOrchestrationService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMINISTRATEUR')")
public class AdminController {
    private final AdminOrchestrationService orchestration;

    public AdminController(AdminOrchestrationService orchestration) {
        this.orchestration = orchestration;
    }

    @GetMapping("/overview")
    public AdminOverview overview(@RequestHeader("Authorization") String authorization) {
        return orchestration.overview(authorization);
    }

    @GetMapping("/users")
    public AdminCollection<Object> users(@RequestHeader("Authorization") String authorization) {
        return orchestration.users(authorization);
    }

    @GetMapping("/reports")
    public AdminCollection<Object> reports(@RequestHeader("Authorization") String authorization) {
        return orchestration.reports(authorization);
    }

    @GetMapping("/announcements")
    public AdminCollection<Object> announcements(@RequestHeader("Authorization") String authorization) {
        return orchestration.announcements(authorization);
    }

    @GetMapping({"/audit-logs", "/reports/audit-logs"})
    public List<AdminAuditLog> auditLogs() {
        return orchestration.auditLogs();
    }

    @PutMapping("/users/{id}/role")
    public Object updateUserRole(@AuthenticationPrincipal AdminIdentity actor,
                                 @RequestHeader("Authorization") String authorization,
                                 @PathVariable Long id,
                                 @Valid @RequestBody RoleUpdateRequest request) {
        return orchestration.updateUserRole(actor, authorization, id, request.role(), request.reason());
    }

    @PatchMapping("/reports/{id}/status")
    public Object updateReportStatus(@AuthenticationPrincipal AdminIdentity actor,
                                     @RequestHeader("Authorization") String authorization,
                                     @PathVariable Long id,
                                     @Valid @RequestBody ReportStatusRequest request) {
        return orchestration.updateReportStatus(actor, authorization, id,
                Map.of("status", request.status(), "comment",
                        request.comment() == null ? "" : request.comment()));
    }

    @PatchMapping("/reports/{id}/hide")
    public Object hideReport(@AuthenticationPrincipal AdminIdentity actor,
                             @RequestHeader("Authorization") String authorization,
                             @PathVariable Long id,
                             @Valid @RequestBody ModerationReasonRequest request) {
        return orchestration.hideReport(actor, authorization, id, request.reason());
    }

    @PatchMapping("/announcements/{id}/hide")
    public Object hideAnnouncement(@AuthenticationPrincipal AdminIdentity actor,
                                   @PathVariable Long id,
                                   @Valid @RequestBody ModerationReasonRequest request) {
        return orchestration.hideAnnouncement(actor, id, request.reason());
    }

    @PatchMapping("/candidatures/{id}/decision")
    public Object decideCandidature(@AuthenticationPrincipal AdminIdentity actor,
                                    @RequestHeader("Authorization") String authorization,
                                    @PathVariable Long id,
                                    @Valid @RequestBody CandidatureDecisionRequest request) {
        return orchestration.decideCandidature(actor, authorization, id, request.statut(), request.commentaire());
    }
}
