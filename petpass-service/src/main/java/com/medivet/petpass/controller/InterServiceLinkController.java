package com.medivet.petpass.controller;

import com.medivet.petpass.dto.request.MedicalRecordRequest;
import com.medivet.petpass.dto.request.VetAuthorizationRequest;
import com.medivet.petpass.dto.response.MedicalRecordResponse;
import com.medivet.petpass.dto.response.VetAuthorizationResponse;
import com.medivet.petpass.service.MedicalRecordService;
import com.medivet.petpass.service.VetAuthorizationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@CrossOrigin(origins = "*")
@Tag(name = "Inter-Service PetPass", description = "Endpoints de liaison inter-service directe")
public class InterServiceLinkController {

    @Autowired
    private VetAuthorizationService vetAuthorizationService;

    @Autowired
    private MedicalRecordService medicalRecordService;

    @PostMapping("/vet-authorizations")
    @Operation(summary = "Créer une autorisation vétérinaire directement (Liaison Inter-Service VetBooking)")
    public ResponseEntity<VetAuthorizationResponse> createDirectAuthorization(@RequestBody Map<String, Object> body) {
        Long aId = Long.valueOf(body.get("animalId").toString());
        VetAuthorizationRequest req = new VetAuthorizationRequest();
        req.setVeterinarianId(Long.valueOf(body.get("veterinarianId").toString()));
        if (body.get("veterinarianName") != null) req.setVeterinarianName(body.get("veterinarianName").toString());
        if (body.get("veterinarianEmail") != null) req.setVeterinarianEmail(body.get("veterinarianEmail").toString());
        req.setAccessScope(body.get("accessScope") != null ? body.get("accessScope").toString() : "FULL_ACCESS");
        req.setGrantedDate(body.get("grantedDate") != null ? LocalDate.parse(body.get("grantedDate").toString()) : LocalDate.now());
        req.setExpiryDate(body.get("expiryDate") != null ? LocalDate.parse(body.get("expiryDate").toString()) : LocalDate.now().plusMonths(1));
        if (body.get("status") != null) req.setStatus(body.get("status").toString());
        return ResponseEntity.status(HttpStatus.CREATED).body(vetAuthorizationService.grantAccess(aId, req));
    }

    @PostMapping("/medical-records")
    @Operation(summary = "Créer un acte médical directement (Liaison Inter-Service VetBooking)")
    public ResponseEntity<MedicalRecordResponse> createDirectMedicalRecord(@RequestBody Map<String, Object> body) {
        Long aId = Long.valueOf(body.get("animalId").toString());
        MedicalRecordRequest req = new MedicalRecordRequest();
        if (body.get("consultationDate") != null) {
            try {
                req.setConsultationDate(LocalDateTime.parse(body.get("consultationDate").toString()));
            } catch (Exception ignored) {
                req.setConsultationDate(LocalDateTime.now());
            }
        }
        if (body.get("diagnosis") != null) req.setDiagnosis(body.get("diagnosis").toString());
        if (body.get("treatment") != null) req.setTreatment(body.get("treatment").toString());
        if (body.get("veterinarianName") != null) req.setVeterinarianName(body.get("veterinarianName").toString());
        if (body.get("notes") != null) req.setNotes(body.get("notes").toString());
        return ResponseEntity.status(HttpStatus.CREATED).body(medicalRecordService.addMedicalRecord(aId, req));
    }
}
