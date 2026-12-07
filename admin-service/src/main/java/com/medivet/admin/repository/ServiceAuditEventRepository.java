package com.medivet.admin.repository;

import java.util.List;

import com.medivet.admin.model.ServiceAuditEvent;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ServiceAuditEventRepository extends JpaRepository<ServiceAuditEvent, Long> {

    boolean existsByEventId(String eventId);

    List<ServiceAuditEvent> findTop500ByOrderByOccurredAtDesc();
}
