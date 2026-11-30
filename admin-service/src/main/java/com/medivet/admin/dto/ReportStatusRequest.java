package com.medivet.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReportStatusRequest(
        @NotBlank @Size(max = 40) String status,
        @Size(max = 1000) String comment) {
}
