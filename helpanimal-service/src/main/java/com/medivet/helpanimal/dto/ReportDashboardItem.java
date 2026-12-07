package com.medivet.helpanimal.dto;

import com.medivet.helpanimal.model.Report;
import com.medivet.helpanimal.model.ReportCategory;
import com.medivet.helpanimal.model.ReportStatus;

import java.time.Instant;

public record ReportDashboardItem(
        Long id,
        String species,
        ReportCategory category,
        int severity,
        ReportStatus status,
        String photoUrl,
        String description,
        double latitude,
        double longitude,
        Instant createdAt) {
    public static ReportDashboardItem from(Report report) {
        return new ReportDashboardItem(
                report.getId(),
                report.getSpecies(),
                report.getCategory(),
                report.getSeverity(),
                report.getStatus(),
                report.getPhotoUrl(),
                report.getDescription(),
                report.getLatitude(),
                report.getLongitude(),
                report.getCreatedAt());
    }
}
