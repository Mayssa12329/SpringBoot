package com.medivet.vetpharma.service;

import com.medivet.vetpharma.entity.Pharmacie;
import com.medivet.vetpharma.exception.ResourceNotFoundException;
import com.medivet.vetpharma.repository.PharmacieRepository;
import com.medivet.vetpharma.repository.ReservationRepository;
import com.medivet.vetpharma.repository.StockRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class PharmacieService {

    private final PharmacieRepository repo;
    private final StockRepository stockRepo;
    private final ReservationRepository reservationRepo;

    public PharmacieService(PharmacieRepository repo,
                            StockRepository stockRepo,
                            ReservationRepository reservationRepo) {
        this.repo = repo;
        this.stockRepo = stockRepo;
        this.reservationRepo = reservationRepo;
    }

    public List<Pharmacie> listerToutes() {
        return repo.findAll();
    }

    public List<Pharmacie> listerParVille(String ville) {
        if (ville == null || ville.isBlank()) return listerToutes();
        return repo.findByVilleIgnoreCase(ville);
    }

    public List<Pharmacie> listerParProprietaire(Long ownerId) {
        if (ownerId == null) return List.of();
        return repo.findByOwnerId(ownerId);
    }

    public Pharmacie obtenirParId(Long id) {
        return repo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Pharmacie introuvable : id=" + id));
    }

    @Transactional
    public Pharmacie creer(String nom, String adresse, String ville, String telephone) {
        return creer(nom, adresse, ville, telephone, null);
    }

    @Transactional
    public Pharmacie creer(String nom, String adresse, String ville, String telephone, Long ownerId) {
        return creer(nom, adresse, ville, telephone, ownerId, null, null);
    }

    @Transactional
    public Pharmacie creer(String nom, String adresse, String ville, String telephone, Long ownerId,
                           byte[] imageData, String imageContentType) {
        validerChampsPharmacie(nom, ville);
        Pharmacie pharmacie = new Pharmacie(
                nom.trim(),
                adresse != null ? adresse.trim() : "",
                ville.trim(),
                telephone != null ? telephone.trim() : "",
                ownerId
        );
        if (imageData != null && imageData.length > 0) {
            pharmacie.setImage(imageData, imageContentType);
        }
        return repo.save(pharmacie);
    }

    @Transactional
    public Pharmacie mettreAJour(Long id, String nom, String adresse, String ville, String telephone) {
        return mettreAJour(id, nom, adresse, ville, telephone, null, null);
    }

    /**
     * Met à jour la pharmacie. L'image n'est remplacée que lorsqu'une nouvelle image est fournie,
     * ce qui évite de perdre l'image existante lors d'une simple modification des coordonnées.
     */
    @Transactional
    public Pharmacie mettreAJour(Long id, String nom, String adresse, String ville, String telephone,
                                 byte[] imageData, String imageContentType) {
        validerChampsPharmacie(nom, ville);
        Pharmacie pharmacie = obtenirParId(id);
        pharmacie.updateDetails(nom, adresse, ville, telephone);
        if (imageData != null && imageData.length > 0) {
            pharmacie.setImage(imageData, imageContentType);
        }
        return repo.save(pharmacie);
    }

    /** Supprime la pharmacie ainsi que ses stocks et réservations (contraintes FK). */
    @Transactional
    public void supprimer(Long id) {
        Pharmacie pharmacie = obtenirParId(id);
        reservationRepo.deleteAll(reservationRepo.findAllByPharmacieId(id));
        stockRepo.deleteAll(stockRepo.findByPharmacieId(id));
        repo.delete(pharmacie);
    }

    private static void validerChampsPharmacie(String nom, String ville) {
        if (nom == null || nom.isBlank()) {
            throw new IllegalArgumentException("Le nom de la pharmacie est obligatoire.");
        }
        if (ville == null || ville.isBlank()) {
            throw new IllegalArgumentException("La ville de la pharmacie est obligatoire.");
        }
    }
}
