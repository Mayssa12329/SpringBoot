package com.medivet.admin.controller;

import java.util.List;

import com.medivet.admin.model.ServiceAuditEvent;
import com.medivet.admin.service.ServiceAuditEventService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** RM15 : consultation du journal d'audit centralise des services metier. */
@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMINISTRATEUR')")
public class ServiceAuditController {

    private final ServiceAuditEventService auditService;

    public ServiceAuditController(ServiceAuditEventService auditService) {
        this.auditService = auditService;
    }

    @GetMapping("/audit-logs/services")
    public List<ServiceAuditEvent> serviceAuditLogs() {
        return auditService.latest();
    }
}
