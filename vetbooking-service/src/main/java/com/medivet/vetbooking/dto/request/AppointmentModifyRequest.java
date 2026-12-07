package com.medivet.vetbooking.dto.request;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Payload to modify an existing appointment (reschedule or update notes).
 */
@Schema(description = "Payload to modify an existing appointment (reschedule or update notes)")
public class AppointmentModifyRequest {

    @Schema(example = "55", description = "New slot ID (optional ? omit to keep the current slot)")
    private Long newSlotId;

    @Schema(example = "Follow-up visit after treatment")
    private String notes;

    @Schema(description = "Cancellation/rejection reason (optional)")
    private String reason;

    public Long getNewSlotId() { return newSlotId; }
    public void setNewSlotId(Long newSlotId) { this.newSlotId = newSlotId; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
}
