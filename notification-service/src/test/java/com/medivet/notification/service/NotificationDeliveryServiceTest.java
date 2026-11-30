package com.medivet.notification.service;

import com.medivet.notification.dto.EventReceipt;
import com.medivet.notification.dto.NotificationEventRequest;
import com.medivet.notification.model.Notification;
import com.medivet.notification.model.NotificationEventRecord;
import com.medivet.notification.repository.NotificationEventRepository;
import com.medivet.notification.repository.NotificationPreferenceRepository;
import com.medivet.notification.repository.NotificationRepository;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class NotificationDeliveryServiceTest {
    @Test
    void duplicateEventDoesNotCreateAnotherNotification() {
        NotificationEventRepository events = mock(NotificationEventRepository.class);
        NotificationRepository notifications = mock(NotificationRepository.class);
        NotificationPreferenceRepository preferences = mock(NotificationPreferenceRepository.class);
        NotificationEventRecord existing = event();

        when(events.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("duplicate"));
        when(events.findById("evt-1")).thenReturn(Optional.of(existing));

        EventReceipt receipt = service(events, notifications, preferences).deliver(request());

        assertTrue(receipt.duplicate());
        assertEquals("PROCESSED", receipt.status());
        verifyNoInteractions(notifications);
    }

    @Test
    void retriesFailedDeliveryAtMostThreeTimesThenRecordsSuccess() {
        NotificationEventRepository events = mock(NotificationEventRepository.class);
        NotificationRepository notifications = mock(NotificationRepository.class);
        NotificationPreferenceRepository preferences = mock(NotificationPreferenceRepository.class);
        AtomicReference<NotificationEventRecord> event = new AtomicReference<>();
        AtomicInteger deliveryAttempts = new AtomicInteger();

        when(events.saveAndFlush(any())).thenAnswer(invocation -> {
            event.set(invocation.getArgument(0));
            return event.get();
        });
        when(events.findById("evt-1")).thenAnswer(invocation -> Optional.of(event.get()));
        when(events.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(preferences.findByRecipientId(7L)).thenReturn(Optional.empty());
        when(notifications.save(any(Notification.class))).thenAnswer(invocation -> {
            if (deliveryAttempts.getAndIncrement() < 2) {
                throw new IllegalStateException("temporary delivery failure");
            }
            return invocation.getArgument(0);
        });

        EventReceipt receipt = service(events, notifications, preferences).deliver(request());

        assertEquals("PROCESSED", receipt.status());
        assertEquals(3, receipt.attempts());
        assertEquals(3, deliveryAttempts.get());
        verify(notifications, times(3)).save(any(Notification.class));
    }

    private NotificationDeliveryService service(NotificationEventRepository events,
                                                NotificationRepository notifications,
                                                NotificationPreferenceRepository preferences) {
        PlatformTransactionManager transactionManager = new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(TransactionDefinition definition) {
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) {
            }

            @Override
            public void rollback(TransactionStatus status) {
            }
        };
        return new NotificationDeliveryService(notifications, events, preferences, transactionManager);
    }

    private NotificationEventRequest request() {
        return new NotificationEventRequest("evt-1", 7L, "ADOPTION", "Annonce mise à jour",
                "Une annonce a été mise à jour.", null);
    }

    private NotificationEventRecord event() {
        NotificationEventRecord event = new NotificationEventRecord("evt-1", 7L, "ADOPTION",
                "Annonce mise à jour", "Une annonce a été mise à jour.", null);
        event.markProcessed();
        return event;
    }
}
