package com.medivet.vetbooking.controller;

import com.medivet.vetbooking.dto.request.VetAvailabilityRequest;
import com.medivet.vetbooking.dto.response.VetAvailabilityResponse;
import com.medivet.vetbooking.entity.VetAvailabilityException;
import com.medivet.vetbooking.service.VetAvailabilityService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * REST endpoints for managing vet availabilities and generating slots.
 */
@RestController
@RequestMapping("/api/v1/vets/{vetId}/availabilities")
@Tag(name = "Vet Availabilities", description = "Manage veterinarian weekly schedules and exceptions")
public class VetAvailabilityController {

    private final VetAvailabilityService availabilityService;

    public VetAvailabilityController(VetAvailabilityService availabilityService) {
        this.availabilityService = availabilityService;
    }

    // ── Get availabilities ───────────────────────────────────────────────────

    @Operation(summary = "Get all recurring availabilities for a vet")
    @GetMapping
    public ResponseEntity<List<VetAvailabilityResponse>> getAvailabilities(@PathVariable Long vetId) {
        return ResponseEntity.ok(availabilityService.getAvailabilitiesForVet(vetId));
    }

    // ── Save availabilities ──────────────────────────────────────────────────

    @Operation(
        summary = "Save/update recurring availabilities for a vet",
        description = """
            Replaces all existing availabilities with the new ones.
            Automatically generates slots for the next 60 days.
            """
    )
    @PostMapping
    public ResponseEntity<List<VetAvailabilityResponse>> saveAvailabilities(
            @PathVariable Long vetId,
            @Valid @RequestBody List<VetAvailabilityRequest> requests) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(availabilityService.saveAvailabilities(vetId, requests));
    }

    // ── Delete an availability ───────────────────────────────────────────────

    @Operation(summary = "Delete a specific availability")
    @DeleteMapping("/{availabilityId}")
    public ResponseEntity<Void> deleteAvailability(
            @PathVariable Long vetId,
            @PathVariable Long availabilityId) {
        availabilityService.deleteAvailability(vetId, availabilityId);
        return ResponseEntity.noContent().build();
    }

    // ── Manage exceptions ────────────────────────────────────────────────────

    @Operation(
        summary = "Add an exception (absence or special hours)",
        description = """
            Creates an exception for a specific date.
            Type CLOSED: marks the day as unavailable.
            Type CUSTOM_HOURS: sets custom working hours for that day.
            """
    )
    @PostMapping("/exceptions")
    public ResponseEntity<Void> addException(
            @PathVariable Long vetId,
            @RequestBody Map<String, Object> request) {
        LocalDate date = LocalDate.parse((String) request.get("date"));
        VetAvailabilityException.ExceptionType type = VetAvailabilityException.ExceptionType.valueOf(
                ((String) request.get("type")).toUpperCase()
        );
        String reason = (String) request.getOrDefault("reason", "");
        availabilityService.addException(vetId, date, type, reason);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @Operation(summary = "Get exceptions for a vet in a date range")
    @GetMapping("/exceptions")
    public ResponseEntity<List<VetAvailabilityException>> getExceptions(
            @PathVariable Long vetId,
            @RequestParam LocalDate fromDate,
            @RequestParam LocalDate toDate) {
        return ResponseEntity.ok(availabilityService.getExceptionsForVet(vetId, fromDate, toDate));
    }

    @Operation(summary = "Delete an exception")
    @DeleteMapping("/exceptions/{exceptionId}")
    public ResponseEntity<Void> deleteException(
            @PathVariable Long vetId,
            @PathVariable Long exceptionId) {
        availabilityService.deleteException(vetId, exceptionId);
        return ResponseEntity.noContent().build();
    }

    // ── Generate slots manually ──────────────────────────────────────────────

    @Operation(
        summary = "Manually trigger slot generation",
        description = """
            Generates slots for the specified date range based on current availabilities and exceptions.
            Useful for extending the booking window beyond the automatic 60-day horizon.
            """
    )
    @PostMapping("/generate-slots")
    public ResponseEntity<Map<String, String>> generateSlots(
            @PathVariable Long vetId,
            @RequestParam LocalDate fromDate,
            @RequestParam LocalDate toDate) {
        availabilityService.generateSlotsByVetId(vetId, fromDate, toDate);
        return ResponseEntity.ok(Map.of("message", "Slots generated successfully"));
    }
}
