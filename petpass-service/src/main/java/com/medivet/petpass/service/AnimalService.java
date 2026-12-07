package com.medivet.petpass.service;

import com.medivet.petpass.client.IdentiteVerdict;
import com.medivet.petpass.client.OwnerNameClient;
import com.medivet.petpass.client.VetInteropClient;
import com.medivet.petpass.dto.PetPassMapper;
import com.medivet.petpass.dto.request.AnimalRequest;
import com.medivet.petpass.dto.response.AnimalResponse;
import com.medivet.petpass.exception.DuplicateResourceException;
import com.medivet.petpass.exception.ResourceNotFoundException;
import com.medivet.petpass.model.Animal;
import com.medivet.petpass.model.Medication;
import com.medivet.petpass.model.Vaccination;
import com.medivet.petpass.repository.AnimalRepository;
import com.medivet.petpass.repository.MedicalRecordRepository;
import com.medivet.petpass.repository.MedicationRepository;
import com.medivet.petpass.repository.VaccinationRepository;
import com.medivet.petpass.repository.VetAuthorizationRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Service pour la gestion des animaux de compagnie (PetPass).
 * Fournit les opérations CRUD, requêtes par propriétaire et vérification de puce.
 */
@Service
@Transactional(readOnly = true)
public class AnimalService {

    @Autowired
    private AnimalRepository animalRepository;

    @Autowired
    private MedicationRepository medicationRepository;

    @Autowired
    private VaccinationRepository vaccinationRepository;

    @Autowired(required = false)
    private MedicalRecordRepository medicalRecordRepository;

    @Autowired(required = false)
    private VetAuthorizationRepository vetAuthorizationRepository;

    @Autowired
    private PetPassMapper mapper;

    @Autowired
    private VetInteropClient vetInteropClient;

    @Autowired
    private OwnerNameClient ownerNameClient;

    // ── Queries (DTO) ────────────────────────────────────────────────────────

    public List<AnimalResponse> getAllAnimals() {
        List<AnimalResponse> animals = animalRepository.findAll().stream()
                .map(mapper::toAnimalResponse)
                .collect(Collectors.toList());
        return enrichOwnerNames(animals);
    }

    public List<AnimalResponse> getAnimalsByOwner(Long ownerId) {
        List<AnimalResponse> animals = animalRepository.findByOwnerId(ownerId).stream()
                .map(mapper::toAnimalResponse)
                .collect(Collectors.toList());
        return enrichOwnerNames(animals);
    }

    public AnimalResponse getAnimal(Long id) {
        AnimalResponse response = animalRepository.findById(id)
                .map(mapper::toAnimalResponse)
                .orElseThrow(() -> new ResourceNotFoundException("Animal introuvable avec l'identifiant : " + id));
        enrichOwnerNames(List.of(response));
        return response;
    }

    /**
     * Complète chaque DTO avec le nom du propriétaire, résolu depuis l'auth-service
     * (les noms sont stockés dans auth_db et non dans petpass_db).
     */
    private List<AnimalResponse> enrichOwnerNames(List<AnimalResponse> animals) {
        if (animals == null || animals.isEmpty()) {
            return animals;
        }
        Set<Long> ownerIds = animals.stream()
                .map(AnimalResponse::getOwnerId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (ownerIds.isEmpty()) {
            return animals;
        }
        Map<Long, String> names = ownerNameClient.resolveAll(ownerIds);
        for (AnimalResponse animal : animals) {
            if (animal.getOwnerId() != null) {
                animal.setOwnerName(names.get(animal.getOwnerId()));
            }
        }
        return animals;
    }

    // ── Commandes (DTO) ──────────────────────────────────────────────────────

    @Transactional
    public AnimalResponse createAnimal(AnimalRequest request) {
        if (request.getMicrochipId() != null && !request.getMicrochipId().isBlank()) {
            if (animalRepository.existsByMicrochipId(request.getMicrochipId())) {
                throw new DuplicateResourceException("Un animal avec le numéro de puce " + request.getMicrochipId() + " existe déjà.");
            }
        }
        Animal entity = mapper.toAnimalEntity(request);
        entity.setMicrochipStatus(verifierIdentite(request.getMicrochipId()));
        if (entity.getHealthStatus() == null || entity.getHealthStatus().isBlank()) {
            entity.setHealthStatus(resolveHealthStatus(entity));
        }
        if ((entity.getDescription() == null || entity.getDescription().isBlank())
                && entity.getAdditionalNotes() != null && !entity.getAdditionalNotes().isBlank()) {
            entity.setDescription(entity.getAdditionalNotes());
        }
        Animal saved = animalRepository.save(entity);
        createInitialMedicationsIfPresent(saved);
        syncDeclaredVaccinesIfPresent(saved);
        return mapper.toAnimalResponse(saved);
    }

    /**
     * Déduit un statut de santé cohérent à partir des informations médicales déclarées.
     */
    private String resolveHealthStatus(Animal animal) {
        if (animal.getHealthConditions() != null && !animal.getHealthConditions().isBlank()) {
            return "Suivi médical requis";
        }
        if (animal.getCurrentMedications() != null && !animal.getCurrentMedications().isBlank()) {
            return "Traitement en cours";
        }
        if (animal.getAllergies() != null && !animal.getAllergies().isBlank()) {
            return "Vigilance allergies";
        }
        String vac = animal.getVaccinationStatus();
        if ("NOT_VACCINATED".equalsIgnoreCase(vac)) {
            return "Non vacciné";
        }
        if ("PARTIALLY".equalsIgnoreCase(vac)) {
            return "Vaccins partiels";
        }
        if ("UP_TO_DATE".equalsIgnoreCase(vac)) {
            return "Bonne santé";
        }
        return "Dossier à compléter";
    }

    private void createInitialMedicationsIfPresent(Animal animal) {
        String medsRaw = animal.getCurrentMedications();
        if (medsRaw == null || medsRaw.isBlank()) {
            return;
        }
        java.util.Set<String> existingNames = medicationRepository.findByAnimalIdOrderByCreatedAtDesc(animal.getId())
                .stream()
                .map(m -> m.getMedicationName() != null ? m.getMedicationName().trim().toLowerCase() : "")
                .collect(Collectors.toSet());
        for (String part : medsRaw.split("[,;]")) {
            String medName = part.trim();
            if (!medName.isEmpty() && !existingNames.contains(medName.toLowerCase())) {
                Medication med = new Medication();
                med.setAnimalId(animal.getId());
                med.setMedicationName(medName.length() > 150 ? medName.substring(0, 150) : medName);
                med.setDosage("Déclaré au dossier médical");
                med.setStartDate(LocalDate.now());
                med.setStatus("En cours");
                med.setVeterinarianName("Déclaré par le propriétaire");
                medicationRepository.save(med);
                existingNames.add(medName.toLowerCase());
            }
        }
    }

    private void syncDeclaredVaccinesIfPresent(Animal animal) {
        String vacRaw = animal.getDeclaredVaccines();
        if (vacRaw == null || vacRaw.isBlank()) {
            return;
        }
        java.util.Set<String> existingNames = vaccinationRepository.findByAnimalIdOrderByDateAdministeredDesc(animal.getId())
                .stream()
                .map(v -> v.getVaccineName() != null ? v.getVaccineName().trim().toLowerCase() : "")
                .collect(Collectors.toSet());
        for (String part : vacRaw.split("[,;]")) {
            String vacName = part.trim();
            if (!vacName.isEmpty() && !existingNames.contains(vacName.toLowerCase())) {
                Vaccination vac = new Vaccination();
                vac.setAnimalId(animal.getId());
                vac.setVaccineName(vacName.length() > 100 ? vacName.substring(0, 100) : vacName);
                vac.setDateAdministered(LocalDate.now());
                vac.setNextDueDate(LocalDate.now().plusYears(1));
                vac.setVeterinarianName("Déclaré par le propriétaire");
                vac.setStatus("À jour");
                vaccinationRepository.save(vac);
                existingNames.add(vacName.toLowerCase());
            }
        }
    }

    /**
     * RM10 / RM13 : interroge le registre VetInterop (SOAP) pour le statut d'identité de la puce.
     * Une puce inconnue est un résultat métier (NOT_FOUND), pas une erreur.
     * Registre injoignable : l'animal est tout de même enregistré en PENDING (« en attente »).
     */
    private String verifierIdentite(String microchipId) {
        if (microchipId == null || microchipId.isBlank()) {
            return null;
        }
        IdentiteVerdict verdict = vetInteropClient.verifier(microchipId);
        return verdict == IdentiteVerdict.INDISPONIBLE ? "PENDING" : verdict.name();
    }

    @Transactional
    public AnimalResponse updateAnimal(Long id, AnimalRequest request) {
        Animal existing = animalRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Impossible de mettre à jour : animal introuvable avec l'identifiant : " + id));

        if (request.getMicrochipId() != null && !request.getMicrochipId().isBlank()
                && !request.getMicrochipId().equals(existing.getMicrochipId())) {
            if (animalRepository.existsByMicrochipId(request.getMicrochipId())) {
                throw new DuplicateResourceException("Le numéro de puce " + request.getMicrochipId() + " est déjà attribué à un autre animal.");
            }
        }

        String previousChip = existing.getMicrochipId();
        boolean chipChanged = request.getMicrochipId() != null
                && !request.getMicrochipId().equals(previousChip);

        mapper.updateAnimalEntity(existing, request);
        if (chipChanged || existing.getMicrochipStatus() == null) {
            existing.setMicrochipStatus(verifierIdentite(existing.getMicrochipId()));
        }
        if (request.getHealthStatus() == null || request.getHealthStatus().isBlank()) {
            existing.setHealthStatus(resolveHealthStatus(existing));
        }
        if ((existing.getDescription() == null || existing.getDescription().isBlank())
                && existing.getAdditionalNotes() != null && !existing.getAdditionalNotes().isBlank()) {
            existing.setDescription(existing.getAdditionalNotes());
        }
        Animal updated = animalRepository.save(existing);
        createInitialMedicationsIfPresent(updated);
        syncDeclaredVaccinesIfPresent(updated);
        AnimalResponse res = mapper.toAnimalResponse(updated);
        enrichOwnerNames(List.of(res));
        return res;
    }

    /**
     * Met à jour uniquement l'âge (via birthDate), le poids et les « Détails médicaux » d'un animal
     * (sans toucher à son identité : nom, espèce, race, sexe, puce, photo, propriétaire).
     */
    @Transactional
    public AnimalResponse updateMedicalDetailsOnly(Long id, AnimalRequest request) {
        Animal existing = animalRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Impossible de mettre à jour : animal introuvable avec l'identifiant : " + id));

        if (request.getWeight() != null && request.getWeight() > 0) {
            existing.setWeight(request.getWeight());
        }
        if (request.getBirthDate() != null && !request.getBirthDate().isAfter(LocalDate.now())) {
            existing.setBirthDate(request.getBirthDate());
        }
        if (request.getIsSterilized() != null) {
            existing.setIsSterilized(request.getIsSterilized());
        }
        if (request.getVaccinationStatus() != null) {
            existing.setVaccinationStatus(request.getVaccinationStatus());
        }
        if (request.getDeclaredVaccines() != null) {
            existing.setDeclaredVaccines(cleanOptionalText(request.getDeclaredVaccines()));
        }
        if (request.getHealthConditions() != null) {
            existing.setHealthConditions(cleanOptionalText(request.getHealthConditions()));
        }
        if (request.getAllergies() != null) {
            existing.setAllergies(cleanOptionalText(request.getAllergies()));
        }
        if (request.getCurrentMedications() != null) {
            existing.setCurrentMedications(cleanOptionalText(request.getCurrentMedications()));
        }
        if (request.getAdditionalNotes() != null) {
            String cleanNotes = cleanOptionalText(request.getAdditionalNotes());
            existing.setAdditionalNotes(cleanNotes);
            existing.setDescription(cleanNotes);
        } else if (request.getDescription() != null) {
            existing.setDescription(cleanOptionalText(request.getDescription()));
        }
        existing.setHealthStatus(resolveHealthStatus(existing));

        Animal updated = animalRepository.save(existing);
        createInitialMedicationsIfPresent(updated);
        syncDeclaredVaccinesIfPresent(updated);
        AnimalResponse res = mapper.toAnimalResponse(updated);
        enrichOwnerNames(List.of(res));
        return res;
    }

    private String cleanOptionalText(String val) {
        return (val != null && !val.trim().isEmpty()) ? val.trim() : null;
    }

    @Transactional
    public void deleteAnimal(Long id) {
        if (!animalRepository.existsById(id)) {
            throw new ResourceNotFoundException("Impossible de supprimer : animal introuvable avec l'identifiant : " + id);
        }
        if (vaccinationRepository != null) {
            vaccinationRepository.deleteAll(vaccinationRepository.findByAnimalIdOrderByDateAdministeredDesc(id));
        }
        if (medicationRepository != null) {
            medicationRepository.deleteAll(medicationRepository.findByAnimalIdOrderByCreatedAtDesc(id));
        }
        if (medicalRecordRepository != null) {
            medicalRecordRepository.deleteAll(medicalRecordRepository.findByAnimalIdOrderByConsultationDateDesc(id));
        }
        if (vetAuthorizationRepository != null) {
            vetAuthorizationRepository.deleteAll(vetAuthorizationRepository.findByAnimalId(id));
        }
        animalRepository.deleteById(id);
    }

    @Transactional
    public String updateAnimalPhoto(Long id, String base64Data) {
        Animal animal = animalRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Animal introuvable avec l'identifiant : " + id));
        animal.setPhotoUrl(base64Data);
        animalRepository.save(animal);
        return base64Data;
    }

    public boolean microchipExists(String microchipId) {
        return animalRepository.existsByMicrochipId(microchipId);
    }

    // ── Méthodes de compatibilité inter-services (Entity) ───────────────────
    // Utilisées notamment par VetBooking (AppointmentService)
    public Optional<Animal> getAnimalById(Long id) {
        return animalRepository.findById(id);
    }

    @Transactional
    public Animal createAnimal(Animal animal) {
        return animalRepository.save(animal);
    }
}
