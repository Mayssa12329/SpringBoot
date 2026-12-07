package com.medivet.notification.service;

import com.medivet.notification.dto.NotificationPreferenceRequest;
import com.medivet.notification.dto.NotificationStats;
import com.medivet.notification.model.Notification;
import com.medivet.notification.model.NotificationPreference;
import com.medivet.notification.repository.NotificationPreferenceRepository;
import com.medivet.notification.repository.NotificationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class NotificationQueryService {
    private final NotificationRepository notifications;
    private final NotificationPreferenceRepository preferences;

    public NotificationQueryService(NotificationRepository notifications,
                                    NotificationPreferenceRepository preferences) {
        this.notifications = notifications;
        this.preferences = preferences;
    }

    public List<Notification> list(Long recipientId) {
        return notifications.findAllByRecipientIdOrderByDateCreationDesc(recipientId);
    }

    public long unreadCount(Long recipientId) {
        return notifications.countByRecipientIdAndLuFalse(recipientId);
    }

    public NotificationStats stats() {
        long read = notifications.countByLuTrue();
        long unread = notifications.countByLuFalse();
        return new NotificationStats(read + unread, read, unread);
    }

    @Transactional
    public void markRead(Long recipientId, Long notificationId) {
        notifications.findByIdAndRecipientId(notificationId, recipientId)
                .ifPresent(Notification::markRead);
    }

    @Transactional
    public void markAllRead(Long recipientId) {
        notifications.findAllByRecipientIdOrderByDateCreationDesc(recipientId)
                .stream().filter(notification -> !notification.isLu()).forEach(Notification::markRead);
    }

    @Transactional
    public NotificationPreference getPreferences(Long recipientId) {
        return preferences.findByRecipientId(recipientId)
                .orElseGet(() -> preferences.save(new NotificationPreference(recipientId)));
    }

    @Transactional
    public NotificationPreference updatePreferences(Long recipientId, NotificationPreferenceRequest request) {
        NotificationPreference preference = preferences.findByRecipientId(recipientId)
                .orElseGet(() -> new NotificationPreference(recipientId));
        preference.update(
                value(request.inAppEnabled(), preference.isInAppEnabled()),
                value(request.appointmentsEnabled(), preference.isAppointmentsEnabled()),
                value(request.vaccinationsEnabled(), preference.isVaccinationsEnabled()),
                value(request.rescueEnabled(), preference.isRescueEnabled()),
                value(request.adoptionsEnabled(), preference.isAdoptionsEnabled()),
                value(request.pharmacyEnabled(), preference.isPharmacyEnabled()),
                request.zone());
        return preferences.save(preference);
    }

    private boolean value(Boolean requested, boolean current) {
        return requested == null ? current : requested;
    }
}
