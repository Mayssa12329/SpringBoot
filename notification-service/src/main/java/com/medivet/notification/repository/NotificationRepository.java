package com.medivet.notification.repository;

import com.medivet.notification.model.Notification;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {
    List<Notification> findAllByRecipientIdOrderByDateCreationDesc(Long recipientId);
    long countByRecipientIdAndLuFalse(Long recipientId);
    long countByLuTrue();
    long countByLuFalse();
    Optional<Notification> findByIdAndRecipientId(Long id, Long recipientId);
    boolean existsByEventId(String eventId);
}
