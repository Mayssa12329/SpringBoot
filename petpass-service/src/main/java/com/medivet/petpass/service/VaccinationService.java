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
        validateCoherenceDates(request);
        Vaccination vaccination = mapper.toVaccinationEntity(request);
        vaccination.setAnimalId(animalId);
        Vaccination saved = vaccinationRepository.save(vaccination);
        publishReminder(saved);
        return mapper.toVaccinationResponse(saved);
    }

    @Transactional
    public VaccinationResponse updateVaccination(Long id, VaccinationRequest request) {
        Vaccination existing = vaccinationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Vaccination introuvable avec l'identifiant : " + id));
        validateCoherenceDates(request);
        mapper.updateVaccinationEntity(existing, request);
        Vaccination updated = vaccinationRepository.save(existing);
        // Scenario : apres une creation OU une modification, republier le rappel de vaccination.
        publishReminder(updated);
        return mapper.toVaccinationResponse(updated);
    }

    @Transactional
    public void deleteVaccination(Long id) {
        if (!vaccinationRepository.existsById(id)) {
            throw new ResourceNotFoundException("Vaccination introuvable avec l'identifiant : " + id);
        }
        vaccinationRepository.deleteById(id);
    }

    /**
     * Valide la date d'administration (obligatoire, portee par le DTO) et la coherence
     * avec la date de prochaine dose. Toute incoherence est rejetee avant persistance.
     */
    private void validateCoherenceDates(VaccinationRequest request) {
        if (request.getDateAdministered() != null && request.getNextDueDate() != null
                && request.getNextDueDate().isBefore(request.getDateAdministered())) {
            throw new IllegalArgumentException(
                    "La date de prochaine dose doit être postérieure ou égale à la date d'administration.");
        }
    }

    /**
     * Scenario 4/19 : si un rappel est planifie, publier un evenement pour NotificationService.
     * Le relais sur le bus se fait apres validation de la transaction (RM14).
     */
    private void publishReminder(Vaccination vaccination) {
        if (vaccination.getNextDueDate() == null) {
            return;
        }
        Animal animal = animalRepository.findById(vaccination.getAnimalId()).orElse(null);
        if (animal != null && animal.getOwnerId() != null) {
            eventPublisher.publishEvent(new VaccinationReminderEvent(
                    vaccination.getAnimalId(), vaccination.getId(), vaccination.getVaccineName(),
                    vaccination.getNextDueDate(), animal.getOwnerId()));
        }
    }
}
