package com.medivet.petpass.service;

import com.medivet.petpass.dto.PetPassMapper;
import com.medivet.petpass.dto.request.VaccinationRequest;
import com.medivet.petpass.dto.response.VaccinationResponse;
import com.medivet.petpass.event.VaccinationReminderEvent;
import com.medivet.petpass.exception.ResourceNotFoundException;
import com.medivet.petpass.model.Animal;
import com.medivet.petpass.model.Vaccination;
import com.medivet.petpass.repository.AnimalRepository;
import com.medivet.petpass.repository.VaccinationRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Service pour la gestion des vaccinations (PetPass - US10).
 */
@Service
@Transactional(readOnly = true)
public class VaccinationService {

    @Autowired
    private VaccinationRepository vaccinationRepository;

    @Autowired
    private AnimalRepository animalRepository;

    @Autowired
    private PetPassMapper mapper;

    @Autowired
    private ApplicationEventPublisher eventPublisher;

    public List<VaccinationResponse> getVaccinationsByAnimal(Long animalId) {
        if (!animalRepository.existsById(animalId)) {
            throw new ResourceNotFoundException("Animal introuvable avec l'identifiant : " + animalId);
        }
        return vaccinationRepository.findByAnimalIdOrderByDateAdministeredDesc(animalId).stream()
                .map(mapper::toVaccinationResponse)
                .collect(Collectors.toList());
    }

    public VaccinationResponse getVaccination(Long id) {
        return vaccinationRepository.findById(id)
                .map(mapper::toVaccinationResponse)
                .orElseThrow(() -> new ResourceNotFoundException("Vaccination introuvable avec l'identifiant : " + id));
    }

    @Transactional
    public VaccinationResponse addVaccination(Long animalId, VaccinationRequest request) {
        if (!animalRepository.existsById(animalId)) {
            throw new ResourceNotFoundException("Animal introuvable avec l'identifiant : " + animalId);
        }
        Vaccination vaccination = mapper.toVaccinationEntity(request);
        vaccination.setAnimalId(animalId);
        Vaccination saved = vaccinationRepository.save(vaccination);
        // Scenario 4 : si un rappel doit etre programme, publier un evenement pour NotificationService.
        // Le relais sur le bus se fait apres validation de la transaction (RM14).
        if (saved.getNextDueDate() != null) {
            Animal animal = animalRepository.findById(animalId).orElse(null);
            if (animal != null && animal.getOwnerId() != null) {
                eventPublisher.publishEvent(new VaccinationReminderEvent(
                        animalId, saved.getId(), saved.getVaccineName(), saved.getNextDueDate(),
                        animal.getOwnerId()));
            }
        }
        return mapper.toVaccinationResponse(saved);
    }

    @Transactional
    public VaccinationResponse updateVaccination(Long id, VaccinationRequest request) {
        Vaccination existing = vaccinationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Vaccination introuvable avec l'identifiant : " + id));
        mapper.updateVaccinationEntity(existing, request);
        Vaccination updated = vaccinationRepository.save(existing);
        return mapper.toVaccinationResponse(updated);
    }

    @Transactional
    public void deleteVaccination(Long id) {
        if (!vaccinationRepository.existsById(id)) {
            throw new ResourceNotFoundException("Vaccination introuvable avec l'identifiant : " + id);
        }
        vaccinationRepository.deleteById(id);
    }
}
