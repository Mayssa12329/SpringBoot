package com.medivet.admin.repository;

import com.medivet.admin.model.AdminAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AdminAuditRepository extends JpaRepository<AdminAuditLog, Long> {
    List<AdminAuditLog> findTop500ByOrderByCreatedAtDesc();
}
