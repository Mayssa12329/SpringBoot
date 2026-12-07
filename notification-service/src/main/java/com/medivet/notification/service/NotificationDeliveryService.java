package com.medivet.notification.service;

import com.medivet.notification.dto.EventReceipt;
import com.medivet.notification.dto.NotificationEventRequest;
import com.medivet.notification.model.Notification;
import com.medivet.notification.model.NotificationEventRecord;
import com.medivet.notification.model.NotificationPreference;
import com.medivet.notification.repository.NotificationEventRepository;
import com.medivet.notification.repository.NotificationPreferenceRepository;
import com.medivet.notification.repository.NotificationRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class NotificationDeliveryService {
    private static final int MAX_ATTEMPTS = 3;

    private final NotificationRepository notifications;
    private final NotificationEventRepository events;
    private final NotificationPreferenceRepository preferences;
    private final TransactionTemplate transactions;

    public NotificationDeliveryService(NotificationRepository notifications,
                                        NotificationEventRepository events,
                                        NotificationPreferenceRepository preferences,
                                        PlatformTransactionManager transactionManager) {
        this.notifications = notifications;
        this.events = events;
        this.preferences = preferences;
        this.transactions = new TransactionTemplate(transactionManager);
    }

    public EventReceipt deliver(NotificationEventRequest request) {
        // RM14 : un evenement deja traite ne doit pas generer une seconde notification.
        // On detecte le doublon avant l'enregistrement, car saveAndFlush() effectue un merge
        // (identifiant assigne) qui n'echoue pas sur un enregistrement existant.
        NotificationEventRecord alreadyKnown = events.findById(request.eventId()).orElse(null);
        if (alreadyKnown != null) {
            return receipt(alreadyKnown, true);
        }

        NotificationEventRecord event = new NotificationEventRecord(request.eventId(), request.recipientId(),
                request.type(), request.titre(), request.message(), request.zone());
        try {
            events.saveAndFlush(event);
        } catch (DataIntegrityViolationException duplicate) {
            NotificationEventRecord existing = events.findById(request.eventId()).orElseThrow(() -> duplicate);
            return receipt(existing, true);
        }

        for (int attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            try {
                transactions.executeWithoutResult(status -> process(request.eventId()));
                NotificationEventRecord processed = events.findById(request.eventId()).orElseThrow();
                return receipt(processed, false);
            } catch (RuntimeException failure) {
                events.findById(request.eventId()).ifPresent(record -> {
                    record.markAttemptFailed(failure.getMessage());
                    events.save(record);
                });
            }
        }

        NotificationEventRecord failed = events.findById(request.eventId()).orElseThrow();
        return receipt(failed, false);
    }

    private void process(String eventId) {
        NotificationEventRecord event = events.findById(eventId).orElseThrow();
        if (!"PENDING".equals(event.getStatus())) {
            return;
        }

        NotificationPreference preference = preferences.findByRecipientId(event.getRecipientId()).orElse(null);
        if (preference != null && !preference.accepts(event.getType(), event.getZone())) {
            event.markSkipped();
            events.save(event);
            return;
        }

        notifications.save(new Notification(event.getRecipientId(), eventId,
                event.getType(), event.getTitre(), event.getMessage()));
        event.markProcessed();
        events.save(event);
    }

    private EventReceipt receipt(NotificationEventRecord event, boolean duplicate) {
        return new EventReceipt(event.getEventId(), event.getStatus(), event.getAttempts(), duplicate);
    }
}
