package com.medivet.rescue.controller;

import com.medivet.rescue.dto.MissionDto.MissionResponse;
import com.medivet.rescue.dto.MissionDto.TimelineEventDto;
import com.medivet.rescue.model.Mission;
import com.medivet.rescue.model.MissionEvent;
import com.medivet.rescue.model.MissionEventType;
import com.medivet.rescue.model.MissionStatus;
import com.medivet.rescue.repository.MissionEventRepository;
import com.medivet.rescue.repository.MissionRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/dashboard")
public class AdminDashboardController {
    private static final DateTimeFormatter TIME_FORMAT =
            DateTimeFormatter.ofPattern("HH:mm").withZone(ZoneId.systemDefault());

    private final MissionRepository missionRepository;
    private final MissionEventRepository eventRepository;
    private final Clock clock;
    private final byte[] internalToken;

    public AdminDashboardController(MissionRepository missionRepository,
                                    MissionEventRepository eventRepository,
                                    Clock clock,
                                    @Value("${admin.internal-token:local-admin-service-token}") String internalToken) {
        this.missionRepository = missionRepository;
        this.eventRepository = eventRepository;
        this.clock = clock;
        this.internalToken = internalToken.getBytes(StandardCharsets.UTF_8);
    }

    @GetMapping
    public DashboardData dashboard(
            @RequestHeader(value = "X-Admin-Internal-Token", required = false) String token) {
        requireInternalToken(token);
        List<MissionResponse> missions = missionRepository.findAll().stream()
                .map(this::toResponse)
                .toList();
        List<TimelineEventDto> events = eventRepository.findAll().stream()
                .sorted(Comparator.comparing(MissionEvent::getOccurredAt).reversed())
                .map(this::toResponse)
                .toList();
        return new DashboardData(missions, events);
    }

    private MissionResponse toResponse(Mission mission) {
        String title = mission.getSpecies() == null
                ? "Incident #" + mission.getReportId()
                : mission.getSpecies();
        String status = switch (mission.getStatus()) {
            case OPEN -> "Pending";
            case ASSIGNED -> "Assigned";
            case IN_PROGRESS -> "In Progress";
            case COMPLETED -> "Completed";
            case ESCALATED -> "Escalated";
        };
        long minutes = Math.max(1, Duration.between(mission.getCreatedAt(), clock.instant()).toMinutes());
        String timeAgo = minutes < 60 ? minutes + " min ago" : (minutes / 60) + " h ago";
        String priority = switch (mission.getSeverity()) {
            case 1 -> "High Priority";
            case 2 -> "Medium";
            default -> "Low";
        };
        String location = "Sfax (" + String.format("%.3f", mission.getLatitude())
                + ", " + String.format("%.3f", mission.getLongitude()) + ")";
        return new MissionResponse(
                mission.getId(), mission.getMissionId(), mission.getReportId(), title,
                mission.getSpecies(), location, priority, status, timeAgo,
                new double[]{mission.getLatitude(), mission.getLongitude()},
                null,
                mission.getIntervenantId() == null ? null : "Intervenant #" + mission.getIntervenantId());
    }

    private TimelineEventDto toResponse(MissionEvent event) {
        MissionEventType type = event.getType();
        String color = type == MissionEventType.ASSIGNED ? "#10b981"
                : type == MissionEventType.PUBLISHED ? "#3b82f6" : "#f59e0b";
        return new TimelineEventDto(
                event.getId(),
                TIME_FORMAT.format(event.getOccurredAt()),
                event.getMessage() == null ? "Événement de mission" : event.getMessage(),
                "Événement: " + type.name(),
                color,
                event.getOccurredAt());
    }

    private void requireInternalToken(String token) {
        if (token == null || !java.security.MessageDigest.isEqual(
                internalToken, token.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Jeton administrateur interne invalide");
        }
    }

    public record DashboardData(List<MissionResponse> missions, List<TimelineEventDto> missionEvents) {
    }
}
