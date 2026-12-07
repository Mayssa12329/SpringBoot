package com.medivet.vetbooking.service;

import com.medivet.vetbooking.dto.VetBookingMapper;
import com.medivet.vetbooking.dto.request.AppointmentModifyRequest;
import com.medivet.vetbooking.dto.request.AppointmentRequest;
import com.medivet.vetbooking.dto.response.AppointmentResponse;
import com.medivet.vetbooking.entity.Appointment;
import com.medivet.vetbooking.entity.Slot;
import com.medivet.vetbooking.entity.Vet;
import com.medivet.vetbooking.enums.AppointmentStatus;
import com.medivet.vetbooking.enums.NotificationType;
import com.medivet.vetbooking.enums.SlotStatus;
import com.medivet.vetbooking.event.NotificationEvent;
import com.medivet.vetbooking.exception.IncompatibleConsultationTypeException;
import com.medivet.vetbooking.exception.InvalidOperationException;
import com.medivet.vetbooking.exception.ResourceNotFoundException;
import com.medivet.vetbooking.exception.SlotAlreadyBookedException;
import com.medivet.vetbooking.repository.AppointmentRepository;
import com.medivet.vetbooking.repository.SlotRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Handles appointment booking, modification and cancellation.
 *
 * Business rules enforced:
 *  - RM06 : one confirmed appointment per slot (pessimistic lock + status check)
 *  - RM07 : vet must support the requested consultation type
 *  - RM07 : late cancellation (< 2 h before start) -> status LATE_CANCELLED
 *  - RM08 : cancellation triggers waiting-list processing (delegated to WaitingListService)
 *  - RM09 : link with PetPassService (validates pet, grants vet authorization upon booking, records consultation on complete)
 *  - US17 : each state change publishes a NotificationEvent (persisted by NotificationService)
 */
@Service
@Transactional(readOnly = true)
public class AppointmentService {

    private static final int LATE_CANCELLATION_THRESHOLD_HOURS = 2;
    private static final DateTimeFormatter SLOT_FMT =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final AppointmentRepository appointmentRepository;
    private final SlotRepository slotRepository;
    private final VetService vetService;
    private final WaitingListService waitingListService;
    private final VetBookingMapper mapper;
    private final ApplicationEventPublisher eventPublisher;

    @Value("${petpass.service.url:http://petpass-service:8082}")
    private String petpassServiceUrl;

    @Autowired(required = false)
    private RestTemplate restTemplate;

    public AppointmentService(AppointmentRepository appointmentRepository,
                               SlotRepository slotRepository,
                               VetService vetService,
                               WaitingListService waitingListService,
                               VetBookingMapper mapper,
                               ApplicationEventPublisher eventPublisher) {
        this.appointmentRepository = appointmentRepository;
        this.slotRepository        = slotRepository;
        this.vetService            = vetService;
        this.waitingListService    = waitingListService;
        this.mapper                = mapper;
        this.eventPublisher        = eventPublisher;
    }

    // ── Book (US15) ───────────────────────────────────────────────────────────

    @Transactional
    public AppointmentResponse book(AppointmentRequest request) {
        Slot slot = slotRepository.findByIdWithLock(request.getSlotId())
                .orElseThrow(() -> new ResourceNotFoundException("Slot", request.getSlotId()));

        if (slot.getStatus() != SlotStatus.AVAILABLE) {
            throw new SlotAlreadyBookedException(slot.getId());
        }
        if (slot.getStartTime().isBefore(LocalDateTime.now())) {
            throw new InvalidOperationException("Impossible de r?server un cr?neau pass?.");
        }

        Vet vet = slot.getVet();
        if (vet.getConsultationType() != request.getConsultationType()) {
            throw new IncompatibleConsultationTypeException(
                    vet.getFirstName() + " " + vet.getLastName(),
                    request.getConsultationType().name());
        }

        if (request.getPetId() != null && restTemplate != null) {
            try {
                restTemplate.getForEntity(petpassServiceUrl + "/api/v1/animals/" + request.getPetId(), Object.class);
            } catch (HttpClientErrorException.NotFound e) {
                throw new ResourceNotFoundException("Animal", request.getPetId());
            } catch (Exception ignored) {
            }
        }

        Appointment appointment = appointmentRepository.findBySlot(slot).orElseGet(Appointment::new);
        appointment.setSlot(slot);
        appointment.setOwnerId(request.getOwnerId());
        appointment.setPetId(request.getPetId());
        appointment.setConsultationType(request.getConsultationType());
        appointment.setNotes(request.getNotes());
        appointment.setStatus(AppointmentStatus.PENDING);

        slot.setStatus(SlotStatus.BOOKED);
        slotRepository.save(slot);
        Appointment saved = appointmentRepository.save(appointment);

        publishNotification(
                NotificationType.APPOINTMENT_REQUESTED,
                request.getOwnerId(),
                saved.getId(),
                String.format("Votre demande de rendez-vous avec Dr %s %s le %s a ?t? envoy?e (en attente de confirmation).",
                        vet.getFirstName(), vet.getLastName(),
                        slot.getStartTime().format(SLOT_FMT))
        );

        Long vetRecipientId = resolveVetUserIdByEmail(vet.getEmail());
        if (vetRecipientId != null) {
            publishNotification(
                    NotificationType.APPOINTMENT_REQUESTED,
                    vetRecipientId,
                    saved.getId(),
                    String.format("Nouvelle demande de rendez-vous le %s (motif: %s).",
                            slot.getStartTime().format(SLOT_FMT),
                            request.getNotes() != null && !request.getNotes().isBlank() ? request.getNotes() : "Non pr?cis?")
            );
        }

        return mapper.toAppointmentResponse(saved);
    }

    // ── Get ───────────────────────────────────────────────────────────────────

    public AppointmentResponse getById(Long id) {
        return mapper.toAppointmentResponse(findOrThrow(id));
    }

    public List<AppointmentResponse> getByOwner(Long ownerId) {
        return appointmentRepository.findByOwnerId(ownerId)
                .stream().map(mapper::toAppointmentResponse).toList();
    }

    public List<AppointmentResponse> getByVet(Long vetId) {
        return appointmentRepository.findByVetId(vetId)
                .stream().map(mapper::toAppointmentResponse).toList();
    }

    // ── Modify / Reschedule (US16) ────────────────────────────────────────────

    @Transactional
    public AppointmentResponse modify(Long appointmentId, AppointmentModifyRequest request) {
        Appointment appointment = findOrThrow(appointmentId);

        if (appointment.getStatus() != AppointmentStatus.CONFIRMED && appointment.getStatus() != AppointmentStatus.PENDING) {
            throw new InvalidOperationException("Only CONFIRMED/PENDING appointments can be modified. Current status: " + appointment.getStatus());
        }

        if (request.getNewSlotId() == null) {
            if (request.getNotes() != null) appointment.setNotes(request.getNotes());
            Appointment saved = appointmentRepository.save(appointment);
            publishNotification(NotificationType.APPOINTMENT_MODIFIED, appointment.getOwnerId(), saved.getId(),
                    String.format("Les informations de votre rendez-vous du %s ont ?t? mises ? jour.", appointment.getSlot().getStartTime().format(SLOT_FMT)));
            return mapper.toAppointmentResponse(saved);
        }

        Slot oldSlot = appointment.getSlot();
        if (oldSlot.getId().equals(request.getNewSlotId())) {
            throw new InvalidOperationException("The new slot is the same as the current slot. No change made.");
        }

        Slot newSlot = slotRepository.findByIdWithLock(request.getNewSlotId())
                .orElseThrow(() -> new ResourceNotFoundException("Slot", request.getNewSlotId()));
        if (!newSlot.getVet().getId().equals(oldSlot.getVet().getId())) {
            throw new InvalidOperationException("Cannot reschedule to a different veterinarian.");
        }
        if (newSlot.getStatus() != SlotStatus.AVAILABLE) {
            throw new SlotAlreadyBookedException(newSlot.getId());
        }
        if (newSlot.getStartTime().isBefore(LocalDateTime.now())) {
            throw new InvalidOperationException("Impossible de proposer un cr?neau pass?.");
        }

        oldSlot.setStatus(SlotStatus.AVAILABLE);
        slotRepository.save(oldSlot);
        waitingListService.processNextInQueue(oldSlot);

        newSlot.setStatus(SlotStatus.BOOKED);
        slotRepository.save(newSlot);

        appointment.setSlot(newSlot);
        if (request.getNotes() != null) appointment.setNotes(request.getNotes());
        appointment.setStatus(AppointmentStatus.PENDING);
        Appointment saved = appointmentRepository.save(appointment);
        Vet vet = newSlot.getVet();

        publishNotification(NotificationType.APPOINTMENT_MODIFIED, appointment.getOwnerId(), saved.getId(),
                String.format("Votre rendez-vous avec Dr %s %s a ?t? d?plac?/propos? au %s (en attente de confirmation).",
                        vet.getFirstName(), vet.getLastName(), newSlot.getStartTime().format(SLOT_FMT)));
        return mapper.toAppointmentResponse(saved);
    }

    @Transactional
    public AppointmentResponse cancel(Long appointmentId) {
        Appointment appointment = findOrThrow(appointmentId);

        if (appointment.getStatus() != AppointmentStatus.CONFIRMED
                && appointment.getStatus() != AppointmentStatus.PENDING) {
            throw new InvalidOperationException(
                    "Cannot cancel appointment " + appointmentId
                    + ". Current status: " + appointment.getStatus()
                    + ". Only CONFIRMED or PENDING appointments can be cancelled.");
        }

        LocalDateTime slotStart = appointment.getSlot().getStartTime();
        boolean isLate = LocalDateTime.now().isAfter(slotStart.minusHours(LATE_CANCELLATION_THRESHOLD_HOURS));

        appointment.setStatus(isLate ? AppointmentStatus.LATE_CANCELLED : AppointmentStatus.CANCELLED);

        Slot slot = appointment.getSlot();
        slot.setStatus(SlotStatus.AVAILABLE);
        slotRepository.save(slot);

        Appointment saved = appointmentRepository.save(appointment);
        waitingListService.processNextInQueue(slot);

        String msg = isLate
                ? String.format("Votre rendez-vous du %s a ?t? annul? tardivement (< 2 h avant l'heure).", slotStart.format(SLOT_FMT))
                : String.format("Votre rendez-vous du %s a ?t? annul?.", slotStart.format(SLOT_FMT));
        publishNotification(NotificationType.APPOINTMENT_CANCELLED, appointment.getOwnerId(), saved.getId(), msg);

        Long vetRecipientId = resolveVetUserIdByEmail(slot.getVet().getEmail());
        if (vetRecipientId != null) {
            publishNotification(NotificationType.APPOINTMENT_CANCELLED, vetRecipientId, saved.getId(),
                    String.format("Le rendez-vous du %s a ?t? annul?.", slotStart.format(SLOT_FMT)));
        }

        return mapper.toAppointmentResponse(saved);
    }

    @Transactional
    public AppointmentResponse reject(Long appointmentId, String reason) {
        Appointment appointment = findOrThrow(appointmentId);
        if (appointment.getStatus() != AppointmentStatus.PENDING) {
            throw new InvalidOperationException("Only PENDING appointments can be rejected. Current status: " + appointment.getStatus());
        }
        appointment.setStatus(AppointmentStatus.REJECTED);
        if (reason != null && !reason.isBlank()) {
            String existing = appointment.getNotes();
            appointment.setNotes((existing == null || existing.isBlank() ? "" : existing + "\n") + "Motif refus: " + reason.trim());
        }
        Slot slot = appointment.getSlot();
        slot.setStatus(SlotStatus.AVAILABLE);
        slotRepository.save(slot);
        Appointment saved = appointmentRepository.save(appointment);
        waitingListService.processNextInQueue(slot);

        publishNotification(
                NotificationType.APPOINTMENT_REJECTED,
                saved.getOwnerId(),
                saved.getId(),
                String.format("Votre demande de rendez-vous du %s a ?t? refus?e%s",
                        slot.getStartTime().format(SLOT_FMT),
                        (reason != null && !reason.isBlank()) ? (" : " + reason.trim()) : ".")
        );
        return mapper.toAppointmentResponse(saved);
    }

    @Transactional
    public AppointmentResponse confirm(Long appointmentId) {
        Appointment appointment = findOrThrow(appointmentId);
        if (appointment.getStatus() == AppointmentStatus.CONFIRMED) {
            return mapper.toAppointmentResponse(appointment);
        }
        if (appointment.getStatus() != AppointmentStatus.PENDING) {
            throw new InvalidOperationException(
                    "Only PENDING appointments can be confirmed. Current status: " + appointment.getStatus());
        }
        appointment.setStatus(AppointmentStatus.CONFIRMED);
        Appointment saved = appointmentRepository.save(appointment);
        Vet vet = saved.getSlot().getVet();

        if (saved.getPetId() != null && restTemplate != null) {
            try {
                Map<String, Object> auth = new HashMap<>();
                auth.put("animalId", saved.getPetId());
                auth.put("veterinarianId", vet.getId());
                auth.put("veterinarianName", "Dr. " + vet.getFirstName() + " " + vet.getLastName());
                auth.put("veterinarianEmail", vet.getEmail());
                auth.put("grantedDate", LocalDate.now().toString());
                auth.put("expiryDate", LocalDate.now().plusMonths(1).toString());
                auth.put("status", "Actif");
                restTemplate.postForLocation(petpassServiceUrl + "/api/v1/animals/" + saved.getPetId() + "/authorizations", auth);
            } catch (Exception ignored) {
            }
        }

        publishNotification(
                NotificationType.APPOINTMENT_CONFIRMED,
                saved.getOwnerId(),
                saved.getId(),
                String.format("Votre rendez-vous avec Dr %s %s du %s a ?t? confirm?.",
                        vet.getFirstName(), vet.getLastName(),
                        saved.getSlot().getStartTime().format(SLOT_FMT))
        );
        return mapper.toAppointmentResponse(saved);
    }

    @Transactional
    public AppointmentResponse complete(Long appointmentId) {
        Appointment appointment = findOrThrow(appointmentId);
        if (appointment.getStatus() != AppointmentStatus.CONFIRMED) {
            throw new InvalidOperationException(
                    "Only CONFIRMED appointments can be marked as completed.");
        }
        appointment.setStatus(AppointmentStatus.COMPLETED);
        Appointment saved = appointmentRepository.save(appointment);

        Vet vet = saved.getSlot().getVet();

        // PetPass link (US09 / E09): Record consultation in animal's medical record upon completion
        if (saved.getPetId() != null && restTemplate != null) {
            try {
                Map<String, Object> record = new HashMap<>();
                record.put("animalId", saved.getPetId());
                record.put("consultationDate", saved.getSlot().getStartTime().toString());
                record.put("diagnosis", "Consultation " + saved.getConsultationType().name());
                record.put("treatment", saved.getNotes() != null ? saved.getNotes() : "Visite clinique complétée.");
                record.put("veterinarianName", "Dr. " + vet.getFirstName() + " " + vet.getLastName());
                record.put("notes", "Rendez-vous #" + saved.getId() + " complété via VetBooking.");
                restTemplate.postForLocation(petpassServiceUrl + "/api/v1/medical-records", record);
            } catch (Exception e) {
                // Non-blocking log
            }
        }

        publishNotification(
                NotificationType.APPOINTMENT_COMPLETED,
                saved.getOwnerId(),
                saved.getId(),
                String.format("Votre consultation avec Dr %s %s du %s est terminée. Le compte rendu a été ajouté au carnet PetPass.",
                        vet.getFirstName(), vet.getLastName(),
                        saved.getSlot().getStartTime().format(SLOT_FMT))
        );

        return mapper.toAppointmentResponse(saved);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private Appointment findOrThrow(Long id) {
        return appointmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment", id));
    }

    /**
     * Builds and publishes a NotificationEvent.
     * The idempotency key is: "<type>-<appointmentId>-<recipientId>"
     */
    private void publishNotification(NotificationType type, Long recipientId,
                                     Long appointmentId, String message) {
        if (recipientId == null) return;
        NotificationEvent event = NotificationEvent.builder(this)
                .type(type)
                .recipientId(recipientId)
                .referenceId(appointmentId)
                .message(message)
                .autoKey()
                .build();
        eventPublisher.publishEvent(event);
    }

    /**
     * Best-effort resolution of a vet's user id from auth-service by email.
     * Uses existing public authenticated endpoint /api/utilisateurs/veterinaires.
     * Returns null when unavailable (notification is then skipped for vet side).
     */
    private Long resolveVetUserIdByEmail(String email) {
        if (email == null || email.isBlank() || restTemplate == null) return null;
        String[] bases = new String[]{"http://localhost:8091", "http://localhost:8081"};
        for (String base : bases) {
            try {
                @SuppressWarnings("unchecked")
                java.util.List<java.util.Map<String, Object>> vets = restTemplate.getForObject(
                        base + "/api/utilisateurs/veterinaires", java.util.List.class);
                if (vets == null) continue;
                for (java.util.Map<String, Object> v : vets) {
                    Object e = v.get("email");
                    if (e != null && email.equalsIgnoreCase(String.valueOf(e)) && v.get("id") != null) {
                        return Long.valueOf(String.valueOf(v.get("id")));
                    }
                }
            } catch (Exception ignored) {
            }
        }
        return null;
    }
}
