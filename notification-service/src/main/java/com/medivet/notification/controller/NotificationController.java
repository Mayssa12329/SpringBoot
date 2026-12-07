package com.medivet.notification.controller;

import com.medivet.notification.dto.EventReceipt;
import com.medivet.notification.dto.NotificationEventRequest;
import com.medivet.notification.dto.NotificationPreferenceRequest;
import com.medivet.notification.dto.NotificationStats;
import com.medivet.notification.model.Notification;
import com.medivet.notification.model.NotificationPreference;
import com.medivet.notification.security.CurrentUserService;
import com.medivet.notification.service.NotificationDeliveryService;
import com.medivet.notification.service.NotificationQueryService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {
    private final CurrentUserService currentUser;
    private final NotificationQueryService queryService;
    private final NotificationDeliveryService deliveryService;
    private final byte[] internalToken;

    public NotificationController(CurrentUserService currentUser,
                                  NotificationQueryService queryService,
                                  NotificationDeliveryService deliveryService,
                                  @Value("${notification.internal-token}") String internalToken) {
        this.currentUser = currentUser;
        this.queryService = queryService;
        this.deliveryService = deliveryService;
        this.internalToken = internalToken.getBytes(StandardCharsets.UTF_8);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    public EventReceipt acceptEvent(@Valid @RequestBody NotificationEventRequest request,
                                    HttpServletRequest httpRequest) {
        String provided = httpRequest.getHeader("X-Notification-Token");
        if (provided == null || !MessageDigest.isEqual(internalToken, provided.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Jeton interservice invalide");
        }
        return deliveryService.deliver(request);
    }

    @GetMapping
    public List<Notification> list(@RequestHeader("Authorization") String authorization) {
        return queryService.list(currentUser.userId(authorization));
    }

    @GetMapping("/unread-count")
    public long unreadCount(@RequestHeader("Authorization") String authorization) {
        return queryService.unreadCount(currentUser.userId(authorization));
    }

    @GetMapping("/stats")
    public NotificationStats stats(HttpServletRequest httpRequest) {
        String provided = httpRequest.getHeader("X-Notification-Token");
        if (provided == null || !MessageDigest.isEqual(internalToken, provided.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Jeton interservice invalide");
        }
        return queryService.stats();
    }

    @PutMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markRead(@RequestHeader("Authorization") String authorization, @PathVariable Long id) {
        queryService.markRead(currentUser.userId(authorization), id);
    }

    @PutMapping("/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markAllRead(@RequestHeader("Authorization") String authorization) {
        queryService.markAllRead(currentUser.userId(authorization));
    }

    @GetMapping("/preferences")
    public NotificationPreference preferences(@RequestHeader("Authorization") String authorization) {
        return queryService.getPreferences(currentUser.userId(authorization));
    }

    @PutMapping("/preferences")
    public NotificationPreference updatePreferences(
            @RequestHeader("Authorization") String authorization,
            @Valid @RequestBody NotificationPreferenceRequest request) {
        return queryService.updatePreferences(currentUser.userId(authorization), request);
    }
}
