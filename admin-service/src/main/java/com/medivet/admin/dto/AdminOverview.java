package com.medivet.admin.dto;

public record AdminOverview(
        AdminCollection<Object> users,
        AdminCollection<Object> reports,
        AdminCollection<Object> missions,
        AdminCollection<Object> missionEvents,
        AdminCollection<Object> announcements,
        AdminCollection<Object> candidatures,
        AdminCollection<Object> auditLogs,
        AdminNotificationStats notifications) {
}
