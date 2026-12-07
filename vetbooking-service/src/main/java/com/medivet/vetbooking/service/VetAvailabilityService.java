package com.medivet.vetbooking.service;

import com.medivet.vetbooking.dto.request.VetAvailabilityRequest;
import com.medivet.vetbooking.dto.response.VetAvailabilityResponse;
import com.medivet.vetbooking.entity.Slot;
import com.medivet.vetbooking.entity.Vet;
import com.medivet.vetbooking.entity.VetAvailability;
import com.medivet.vetbooking.entity.VetAvailabilityException;
import com.medivet.vetbooking.enums.SlotStatus;
import com.medivet.vetbooking.exception.ResourceNotFoundException;
import com.medivet.vetbooking.repository.SlotRepository;
import com.medivet.vetbooking.repository.VetAvailabilityExceptionRepository;
import com.medivet.vetbooking.repository.VetAvailabilityRepository;
import com.medivet.vetbooking.repository.VetRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Service for managing vet availabilities and generating slots.
 */
@Service
@Transactional(readOnly = true)
public class VetAvailabilityService {

    private final VetAvailabilityRepository availabilityRepository;
    private final VetAvailabilityExceptionRepository exceptionRepository;
    private final VetRepository vetRepository;
    private final SlotRepository slotRepository;

    public VetAvailabilityService(
            VetAvailabilityRepository availabilityRepository,
            VetAvailabilityExceptionRepository exceptionRepository,
            VetRepository vetRepository,
            SlotRepository slotRepository) {
        this.availabilityRepository = availabilityRepository;
        this.exceptionRepository = exceptionRepository;
        this.vetRepository = vetRepository;
        this.slotRepository = slotRepository;
    }

    // ── Get availabilities ───────────────────────────────────────────────────

    public List<VetAvailabilityResponse> getAvailabilitiesForVet(Long vetId) {
        Vet vet = vetRepository.findById(vetId)
                .orElseThrow(() -> new ResourceNotFoundException("Vet", vetId));
        return availabilityRepository.findByVet(vet).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    // ── Save/Update availabilities ───────────────────────────────────────────

    @Transactional
    public List<VetAvailabilityResponse> saveAvailabilities(Long vetId, List<VetAvailabilityRequest> requests) {
        Vet vet = vetRepository.findById(vetId)
                .orElseThrow(() -> new ResourceNotFoundException("Vet", vetId));

        // Delete existing availabilities for this vet
        availabilityRepository.deleteByVet(vet);
        availabilityRepository.flush();

        // Create new availabilities
        List<VetAvailability> availabilities = new ArrayList<>();
        for (VetAvailabilityRequest req : requests) {
            if (req.getEndTime().isBefore(req.getStartTime()) || req.getEndTime().equals(req.getStartTime())) {
                throw new IllegalArgumentException("End time must be after start time");
            }
            VetAvailability availability = new VetAvailability();
            availability.setVet(vet);
            availability.setDayOfWeek(req.getDayOfWeek());
            availability.setStartTime(req.getStartTime());
            availability.setEndTime(req.getEndTime());
            availability.setSlotDurationMinutes(req.getSlotDurationMinutes());
            availability.setEnabled(req.getEnabled() != null ? req.getEnabled() : true);
            availabilities.add(availability);
        }

        List<VetAvailability> saved = availabilityRepository.saveAll(availabilities);

        // Generate slots for the next 60 days based on new availabilities
        generateSlotsForVet(vet, LocalDate.now(), LocalDate.now().plusDays(60));

        return saved.stream().map(this::toResponse).collect(Collectors.toList());
    }

    // ── Generate slots for a vet ─────────────────────────────────────────────

    /**
     * Generates slots for a vet based on their recurring availabilities and exceptions.
     * Respects existing BOOKED slots and doesn't delete them.
     * 
     * @param vet The veterinarian
     * @param fromDate Start date (inclusive)
     * @param toDate End date (inclusive)
     */
    @Transactional
    public void generateSlotsForVet(Vet vet, LocalDate fromDate, LocalDate toDate) {
        List<VetAvailability> availabilities = availabilityRepository.findByVetAndEnabled(vet, true);
        if (availabilities.isEmpty()) {
            return;
        }

        // Get exceptions for this period
        List<VetAvailabilityException> exceptions = exceptionRepository.findByVetAndDateRange(vet, fromDate, toDate);
        Set<LocalDate> closedDates = exceptions.stream()
                .filter(e -> e.getType() == VetAvailabilityException.ExceptionType.CLOSED)
                .map(VetAvailabilityException::getDate)
                .collect(Collectors.toSet());

        // Get existing slots to avoid duplicates and preserve booked slots
        List<Slot> existingSlots = slotRepository.findByVet(vet).stream()
                .filter(s -> {
                    LocalDate slotDate = s.getStartTime().toLocalDate();
                    return !slotDate.isBefore(fromDate) && !slotDate.isAfter(toDate);
                })
                .collect(Collectors.toList());

        java.util.Map<String, Slot> existingByStart = new java.util.HashMap<>();
        for (Slot s : existingSlots) {
            existingByStart.put(s.getStartTime().toString(), s);
        }

        // Delete only AVAILABLE slots that are not in the new plan / don't match
        Set<String> newSlotKeys = new HashSet<>();
        List<Slot> slotsToCreate = new ArrayList<>();

        // Iterate over each date in the range
        for (LocalDate date = fromDate; !date.isAfter(toDate); date = date.plusDays(1)) {
            if (closedDates.contains(date)) {
                continue; // Skip closed dates
            }

            DayOfWeek dayOfWeek = date.getDayOfWeek();

            // Find availabilities for this day of week
            List<VetAvailability> dayAvailabilities = availabilities.stream()
                    .filter(a -> a.getDayOfWeek() == dayOfWeek)
                    .collect(Collectors.toList());

            for (VetAvailability availability : dayAvailabilities) {
                LocalTime currentTime = availability.getStartTime();
                LocalTime endTime = availability.getEndTime();
                int durationMinutes = availability.getSlotDurationMinutes();

                while (currentTime.plusMinutes(durationMinutes).isBefore(endTime)
                        || currentTime.plusMinutes(durationMinutes).equals(endTime)) {
                    LocalDateTime slotStart = LocalDateTime.of(date, currentTime);
                    LocalDateTime slotEnd = slotStart.plusMinutes(durationMinutes);

                    // Skip past slots
                    if (slotStart.isBefore(LocalDateTime.now())) {
                        currentTime = currentTime.plusMinutes(durationMinutes);
                        continue;
                    }

                    String slotKey = slotStart.toString();
                    if (!newSlotKeys.add(slotKey)) {
                        currentTime = currentTime.plusMinutes(durationMinutes);
                        continue;
                    }

                    Slot existing = existingByStart.get(slotKey);
                    if (existing == null) {
                        Slot newSlot = new Slot();
                        newSlot.setVet(vet);
                        newSlot.setStartTime(slotStart);
                        newSlot.setEndTime(slotEnd);
                        newSlot.setStatus(SlotStatus.AVAILABLE);
                        slotsToCreate.add(newSlot);
                    } else if (existing.getStatus() == SlotStatus.AVAILABLE
                            && !slotEnd.equals(existing.getEndTime())) {
                        // Replace stale AVAILABLE slot (e.g. old 08:00-17:00 block) with exact planned slot
                        slotRepository.delete(existing);
                        slotRepository.flush();
                        Slot newSlot = new Slot();
                        newSlot.setVet(vet);
                        newSlot.setStartTime(slotStart);
                        newSlot.setEndTime(slotEnd);
                        newSlot.setStatus(SlotStatus.AVAILABLE);
                        slotsToCreate.add(newSlot);
                    }
                    // If BOOKED or already matches, keep it.

                    currentTime = currentTime.plusMinutes(durationMinutes);
                }
            }
        }

        // Delete AVAILABLE slots that are no longer in the availability plan
        List<Slot> slotsToDelete = existingSlots.stream()
                .filter(s -> s.getStatus() == SlotStatus.AVAILABLE)
                .filter(s -> !newSlotKeys.contains(s.getStartTime().toString()))
                .collect(Collectors.toList());

        if (!slotsToDelete.isEmpty()) {
            slotRepository.deleteAll(slotsToDelete);
        }

        if (!slotsToCreate.isEmpty()) {
            slotRepository.saveAll(slotsToCreate);
        }
    }

    /**
     * Generates slots by vet ID (convenience wrapper).
     */
    @Transactional
    public void generateSlotsByVetId(Long vetId, LocalDate fromDate, LocalDate toDate) {
        Vet vet = vetRepository.findById(vetId)
                .orElseThrow(() -> new ResourceNotFoundException("Vet", vetId));
        generateSlotsForVet(vet, fromDate, toDate);
    }

    // ── Delete availability ──────────────────────────────────────────────────

    @Transactional
    public void deleteAvailability(Long vetId, Long availabilityId) {
        VetAvailability availability = availabilityRepository.findById(availabilityId)
                .orElseThrow(() -> new ResourceNotFoundException("VetAvailability", availabilityId));
        
        if (!availability.getVet().getId().equals(vetId)) {
            throw new IllegalArgumentException("Availability does not belong to this vet");
        }

        availabilityRepository.delete(availability);
        
        // Regenerate slots after deletion
        generateSlotsForVet(availability.getVet(), LocalDate.now(), LocalDate.now().plusDays(60));
    }

    // ── Manage exceptions ────────────────────────────────────────────────────

    @Transactional
    public void addException(Long vetId, LocalDate date, VetAvailabilityException.ExceptionType type, String reason) {
        Vet vet = vetRepository.findById(vetId)
                .orElseThrow(() -> new ResourceNotFoundException("Vet", vetId));

        VetAvailabilityException exception = new VetAvailabilityException();
        exception.setVet(vet);
        exception.setDate(date);
        exception.setType(type);
        exception.setReason(reason);

        exceptionRepository.save(exception);

        // If CLOSED, delete AVAILABLE slots for that date
        if (type == VetAvailabilityException.ExceptionType.CLOSED) {
            LocalDateTime dayStart = date.atStartOfDay();
            LocalDateTime dayEnd = date.atTime(23, 59, 59);
            List<Slot> slotsToDelete = slotRepository.findByVet(vet).stream()
                    .filter(s -> !s.getStartTime().isBefore(dayStart) && !s.getStartTime().isAfter(dayEnd))
                    .filter(s -> s.getStatus() == SlotStatus.AVAILABLE)
                    .collect(Collectors.toList());
            if (!slotsToDelete.isEmpty()) {
                slotRepository.deleteAll(slotsToDelete);
            }
        }
    }

    @Transactional
    public void deleteException(Long vetId, Long exceptionId) {
        VetAvailabilityException exception = exceptionRepository.findById(exceptionId)
                .orElseThrow(() -> new ResourceNotFoundException("VetAvailabilityException", exceptionId));
        
        if (!exception.getVet().getId().equals(vetId)) {
            throw new IllegalArgumentException("Exception does not belong to this vet");
        }

        LocalDate exceptionDate = exception.getDate();
        exceptionRepository.delete(exception);

        // Regenerate slots for that date
        generateSlotsForVet(exception.getVet(), exceptionDate, exceptionDate);
    }

    public List<VetAvailabilityException> getExceptionsForVet(Long vetId, LocalDate fromDate, LocalDate toDate) {
        Vet vet = vetRepository.findById(vetId)
                .orElseThrow(() -> new ResourceNotFoundException("Vet", vetId));
        return exceptionRepository.findByVetAndDateRange(vet, fromDate, toDate);
    }

    // ── Helper methods ───────────────────────────────────────────────────────

    private VetAvailabilityResponse toResponse(VetAvailability availability) {
        return new VetAvailabilityResponse(
                availability.getId(),
                availability.getVet().getId(),
                availability.getDayOfWeek(),
                availability.getStartTime(),
                availability.getEndTime(),
                availability.getSlotDurationMinutes(),
                availability.isEnabled()
        );
    }
}
