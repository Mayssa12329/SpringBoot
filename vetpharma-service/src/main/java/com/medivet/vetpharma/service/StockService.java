package com.medivet.vetpharma.service;

import com.medivet.vetpharma.entity.Stock;
import com.medivet.vetpharma.exception.ResourceNotFoundException;
import com.medivet.vetpharma.exception.StockIndisponibleException;
import com.medivet.vetpharma.grpc.StockEventBroadcaster;
import com.medivet.vetpharma.grpc.StockUpdatedEvent;
import com.medivet.vetpharma.repository.StockRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class StockService {

    private final StockRepository repo;
    private final ApplicationEventPublisher eventPublisher;

    public StockService(StockRepository repo, ApplicationEventPublisher eventPublisher) {
        this.repo = repo;
        this.eventPublisher = eventPublisher;
    }

    // ── Lecture ───────────────────────────────────────────────────────────

    /**
     * VerifierStock : lecture simple sans verrou (readOnly = true).
     * Le verrou pessimiste n'est nécessaire que pour les opérations d'écriture.
     */
    @Transactional(readOnly = true)
    public Stock verifier(Long produitId, Long pharmacieId) {
        return repo.findByProduitAndPharmacie(produitId, pharmacieId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Stock introuvable pour produit=" + produitId
                        + " pharmacie=" + pharmacieId));
    }

    @Transactional(readOnly = true)
    public List<Stock> listerParPharmacie(Long pharmacieId) {
        return repo.findByPharmacieId(pharmacieId);
    }

    @Transactional(readOnly = true)
    public List<Stock> listerTous() {
        return repo.findAll();
    }

    /** Variante avec associations produit/pharmacie initialisées (streaming SuivreStocks). */
    @Transactional(readOnly = true)
    public List<Stock> listerTousAvecDetails() {
        return repo.findAllWithDetails();
    }

    @Transactional(readOnly = true)
    public List<Stock> listerParPharmacieAvecDetails(Long pharmacieId) {
        return repo.findByPharmacieIdWithDetails(pharmacieId);
    }

    // ── Écriture ─────────────────────────────────────────────────────────

    /**
     * US34 : mise à jour directe de la quantité par la pharmacie (réapprovisionnement,
     * correction d'inventaire). La valeur est absolue, pas un delta.
     */
    @Transactional
    public Stock mettreAJourStock(Long produitId, Long pharmacieId, int nouvelleQuantite) {
        Stock stock = repo.findByProduitAndPharmacieForUpdate(produitId, pharmacieId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Stock introuvable pour produit=" + produitId
                        + " pharmacie=" + pharmacieId));
        stock.mettreAJourQuantite(nouvelleQuantite);
        Stock saved = repo.save(stock);
        publish(saved);
        return saved;
    }

    /**
     * Décrémente le stock de façon atomique (appelé par {@link ReservationService}).
     */
    @Transactional
    public Stock reserver(Long produitId, Long pharmacieId, int quantite) {
        Stock stock = repo.findByProduitAndPharmacieForUpdate(produitId, pharmacieId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Stock introuvable pour produit=" + produitId
                        + " pharmacie=" + pharmacieId));

        if (stock.getQuantiteDispo() < quantite) {
            throw new StockIndisponibleException(
                    "Stock insuffisant : demandé=" + quantite
                    + ", disponible=" + stock.getQuantiteDispo());
        }

        stock.reserver(quantite);
        Stock saved = repo.save(stock);
        publish(saved);
        return saved;
    }

    /**
     * Restitue les unités au stock (annulation / expiration réservation).
     */
    @Transactional
    public void liberer(Long produitId, Long pharmacieId, int quantite) {
        repo.findByProduitAndPharmacieForUpdate(produitId, pharmacieId)
            .ifPresent(s -> {
                s.liberer(quantite);
                publish(repo.save(s));
            });
    }

    /** Diffuse le nouvel état du stock sur le flux gRPC SuivreStocks (après commit). */
    private void publish(Stock stock) {
        eventPublisher.publishEvent(new StockUpdatedEvent(StockEventBroadcaster.toProto(stock)));
    }
}
