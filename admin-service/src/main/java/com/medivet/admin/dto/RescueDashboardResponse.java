package com.medivet.admin.dto;

import java.util.List;
import java.util.Map;

public record RescueDashboardResponse(
        List<Map<String, Object>> missions,
        List<Map<String, Object>> missionEvents) {
}
