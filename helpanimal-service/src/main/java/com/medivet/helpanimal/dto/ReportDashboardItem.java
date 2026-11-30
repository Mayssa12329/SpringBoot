package com.medivet.helpanimal.dto;

import com.medivet.helpanimal.model.Report;
import com.medivet.helpanimal.model.ReportStatus;

import java.time.Instant;

public record ReportDashboardItem(Long id, String species, ReportStatus status, Instant createdAt) {
    public static ReportDashboardItem from(Report report) {
        return new ReportDashboardItem(
                report.getId(),
                report.getSpecies(),
                report.getStatus(),
                report.getCreatedAt());
    }
}
