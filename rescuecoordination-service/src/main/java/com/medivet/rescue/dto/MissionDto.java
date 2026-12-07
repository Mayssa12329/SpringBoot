package com.medivet.rescue.dto;

import java.time.Instant;
import java.util.List;

public class MissionDto {

    public record MissionResponse(
        Long id,
        String missionId,
        Long reportId,
        String title,
        String species,
        String location,
        String priority,
        String status,
        String timeAgo,
        double[] coords,
        String image,
        String assignedResponder
    ) {}

    public record MissionCreateRequest(
        String title,
        String location,
        String priority,
        Long responderId,
        String description,
        Double latitude,
        Double longitude,
        String species
    ) {}

    public record AssignRequest(
        Long responderId
    ) {}

    public record StatusUpdateRequest(
        String status
    ) {}

    public record KpiResponse(
        long activeMissions,
        int respondersAvailable,
        int rescuedToday,
        String avgResponseTime
    ) {}

    public record ResponderDto(
        Long id,
        String name,
        String role,
        String avatar,
        String status,
        String currentMission
    ) {}

    public record TimelineEventDto(
        Long id,
        String time,
        String title,
        String desc,
        String color,
        Instant occurredAt
    ) {}
}
