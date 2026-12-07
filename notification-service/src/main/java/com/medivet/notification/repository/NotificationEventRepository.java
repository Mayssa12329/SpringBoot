package com.medivet.notification.repository;

import com.medivet.notification.model.NotificationEventRecord;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationEventRepository extends JpaRepository<NotificationEventRecord, String> {
}
