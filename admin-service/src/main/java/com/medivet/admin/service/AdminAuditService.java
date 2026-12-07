package com.medivet.admin.service;

import com.medivet.admin.model.AdminAuditLog;
import com.medivet.admin.repository.AdminAuditRepository;
import com.medivet.admin.security.AdminIdentity;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AdminAuditService {
    private final AdminAuditRepository repository;

    public AdminAuditService(AdminAuditRepository repository) {
        this.repository = repository;
    }

    public AdminAuditLog begin(AdminIdentity actor, String action, String targetType,
                               Long targetId, String details) {
        return repository.saveAndFlush(new AdminAuditLog(action, targetType, targetId,
                actor.id(), actor.email(), details));
    }

    public void complete(AdminAuditLog log, String outcome, String details) {
        log.complete(outcome, details);
        repository.save(log);
    }

    public List<AdminAuditLog> latest() {
        return repository.findTop500ByOrderByCreatedAtDesc();
    }
}
