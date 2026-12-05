package com.medivet.vetpharma.controller;

import com.medivet.vetpharma.dto.PharmacieDto;
import com.medivet.vetpharma.dto.ProduitDto;
import com.medivet.vetpharma.dto.ReservationDto;
import com.medivet.vetpharma.entity.Pharmacie;
import com.medivet.vetpharma.entity.Produit;
import com.medivet.vetpharma.entity.Reservation;
import com.medivet.vetpharma.entity.Stock;
import com.medivet.vetpharma.enums.StatutStock;
import com.medivet.vetpharma.exception.ResourceNotFoundException;
import com.medivet.vetpharma.repository.ReservationRepository;
import com.medivet.vetpharma.repository.StockRepository;
import com.medivet.vetpharma.service.PharmacieService;
import com.medivet.vetpharma.service.ProduitService;
import com.medivet.vetpharma.service.ReservationService;
import com.medivet.vetpharma.service.StockService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * REST controller exposant les produits, stocks, pharmacies et réservations vétérinaires au frontend Angular.
 * GET  /api/v1/produits              → liste tous les produits
 * GET  /api/v1/produits/catalogue    → liste les stocks enrichis (produit + pharmacie + quantité)
 * GET  /api/v1/produits/pharmacies   → liste toutes les pharmacies
 * POST /api/v1/produits/reservations → crée une réservation (TTL 15 min)
 * PATCH /api/v1/produits/reservations/{id}/confirm → confirme (pharmacie)
 * PATCH /api/v1/produits/reservations/{id}/refuse  → refuse (pharmacie, restitue le stock)
 * PATCH /api/v1/produits/reservations/{id}/cancel  → annule (propriétaire, restitue le stock)
 */
@RestController
@RequestMapping("/api/v1/produits")
@CrossOrigin(origins = "*")
public class ProduitRestController {

    private final ProduitService produitService;
    private final StockRepository stockRepository;
    private final PharmacieService pharmacieService;
    private final ReservationService reservationService;
    private final StockService stockService;
    private final ReservationRepository reservationRepository;

    public ProduitRestController(ProduitService produitService,
                                 StockRepository stockRepository,
                                 PharmacieService pharmacieService,
                                 ReservationService reservationService,
                                 StockService stockService,
                                 ReservationRepository reservationRepository) {
        this.produitService = produitService;
        this.stockRepository = stockRepository;
        this.pharmacieService = pharmacieService;
        this.reservationService = reservationService;
        this.stockService = stockService;
        this.reservationRepository = reservationRepository;
    }

    public record CatalogueItemDto(
            Long stockId,
            Long produitId,
            String nom,
            String description,
            String categorie,
            String unite,
            BigDecimal prix,
            Long pharmacieId,
            String pharmacieNom,
            String pharmacieAdresse,
            String pharmacieVille,
            String pharmacieTelephone,
            int quantiteDispo,
            String statut
    ) {}

    public record CreateReservationRequest(
            String idempotencyKey,
            Long produitId,
            Long pharmacieId,
            Integer quantite,
            String patientId,
            String animalId
    ) {}

    public record ReservationItemDto(
            Long reservationId,
            Long produitId,
            String produitNom,
            String produitCategorie,
            String produitUnite,
            BigDecimal prixUnitaire,
            Long pharmacieId,
            String pharmacieNom,
            int quantite,
            String patientId,
            String animalId,
            String statut,
            String createdAt,
            String expirationAt
    ) {}

    @GetMapping
    public ResponseEntity<List<ProduitDto>> lister(
            @RequestParam(required = false) String categorie,
            @RequestParam(required = false) String q) {

        List<ProduitDto> produits;

        if (q != null && !q.isBlank()) {
            produits = produitService.rechercher(q, categorie)
                    .stream()
                    .map(ProduitDto::from)
                    .toList();
        } else if (categorie != null && !categorie.isBlank()) {
            produits = produitService.listerParCategorie(categorie)
                    .stream()
                    .map(ProduitDto::from)
                    .toList();
        } else {
            produits = produitService.listerTous()
                    .stream()
                    .map(ProduitDto::from)
                    .toList();
        }

        return ResponseEntity.ok(produits);
    }

    @GetMapping("/catalogue")
    public ResponseEntity<List<CatalogueItemDto>> getCatalogue() {
        List<CatalogueItemDto> items = stockRepository.findAllWithDetails()
                .stream()
                .map(s -> new CatalogueItemDto(
                        s.getStockId(),
                        s.getProduit().getProduitId(),
                        s.getProduit().getNom(),
                        s.getProduit().getDescription(),
                        s.getProduit().getCategorie(),
                        s.getProduit().getUnite(),
                        s.getProduit().getPrix(),
                        s.getPharmacie().getPharmacieId(),
                        s.getPharmacie().getNom(),
                        s.getPharmacie().getAdresse(),
                        s.getPharmacie().getVille(),
                        s.getPharmacie().getTelephone(),
                        s.getQuantiteDispo(),
                        s.getStatut().name()
                ))
                .toList();
        return ResponseEntity.ok(items);
    }

    public record CreatePharmacieRequest(
            String nom,
            String adresse,
            String ville,
            String telephone
    ) {}

    @GetMapping("/pharmacies")
    public ResponseEntity<List<PharmacieDto>> getPharmacies(
            @RequestParam(required = false) String ville) {
        List<PharmacieDto> pharmacies = (ville != null && !ville.isBlank()
                ? pharmacieService.listerParVille(ville)
                : pharmacieService.listerToutes())
                .stream()
                .map(PharmacieDto::from)
                .toList();
        return ResponseEntity.ok(pharmacies);
    }

    @PostMapping("/pharmacies")
    public ResponseEntity<PharmacieDto> createPharmacie(@RequestBody CreatePharmacieRequest req) {
        Pharmacie created = pharmacieService.creer(
                req.nom(),
                req.adresse(),
                req.ville(),
                req.telephone()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(PharmacieDto.from(created));
    }

    @PostMapping("/reservations")
    public ResponseEntity<ReservationDto> createReservation(@RequestBody CreateReservationRequest req) {
        String key = (req.idempotencyKey() != null && !req.idempotencyKey().isBlank())
                ? req.idempotencyKey()
                : UUID.randomUUID().toString();
        int qte = (req.quantite() != null && req.quantite() > 0) ? req.quantite() : 1;
        String patientId = (req.patientId() != null && !req.patientId().isBlank()) ? req.patientId() : "guest";

        Reservation created = reservationService.creer(
                key,
                req.produitId(),
                req.pharmacieId(),
                qte,
                patientId,
                req.animalId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(ReservationDto.from(created));
    }

    @GetMapping("/reservations")
    public ResponseEntity<List<ReservationItemDto>> listReservations(
            @RequestParam(required = false) String patientId) {
        List<Reservation> source;
        if (patientId != null && !patientId.isBlank()) {
            List<String> keys = java.util.Arrays.stream(patientId.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
            source = keys.isEmpty() ? List.of() : reservationRepository.findByPatientIdsWithDetails(keys);
        } else {
            source = reservationRepository.findAllWithDetails();
        }
        List<ReservationItemDto> items = source
                .stream()
                .map(r -> new ReservationItemDto(
                        r.getReservationId(),
                        r.getProduit().getProduitId(),
                        r.getProduit().getNom(),
                        r.getProduit().getCategorie(),
                        r.getProduit().getUnite(),
                        r.getProduit().getPrix(),
                        r.getPharmacie().getPharmacieId(),
                        r.getPharmacie().getNom(),
                        r.getQuantite(),
                        r.getPatientId(),
                        r.getAnimalId(),
                        r.getStatut().name(),
                        r.getCreatedAt().toString(),
                        r.getExpirationAt().toString()
                ))
                .toList();
        return ResponseEntity.ok(items);
    }

    @PatchMapping("/reservations/{id}/confirm")
    public ResponseEntity<ReservationDto> confirmReservation(@PathVariable Long id) {
        return ResponseEntity.ok(ReservationDto.from(reservationService.confirmer(id)));
    }

    @PatchMapping("/reservations/{id}/refuse")
    public ResponseEntity<ReservationDto> refuseReservation(@PathVariable Long id) {
        return ResponseEntity.ok(ReservationDto.from(reservationService.refuser(id)));
    }

    @PatchMapping("/reservations/{id}/cancel")
    public ResponseEntity<ReservationDto> cancelReservation(@PathVariable Long id) {
        return ResponseEntity.ok(ReservationDto.from(reservationService.annuler(id)));
    }

    public record UpdateStockRequest(Integer quantite) {}

    public record CreateProduitWithStockRequest(
            String nom,
            String description,
            String categorie,
            String unite,
            BigDecimal prix,
            Long pharmacieId,
            Integer quantiteDispo
    ) {}

    public record StockStatsDto(
            long totalProduits,
            long stockFaible,
            long commandesDuMois
    ) {}

    @GetMapping("/stats")
    public ResponseEntity<StockStatsDto> getStats() {
        long totalProduits = produitService.listerTous().size();
        long stockFaible = stockRepository.findAll().stream()
                .filter(s -> s.getStatut() == StatutStock.FAIBLE || s.getStatut() == StatutStock.RUPTURE || s.getQuantiteDispo() <= 15)
                .count();
        long commandes = reservationRepository.count();
        return ResponseEntity.ok(new StockStatsDto(totalProduits, stockFaible, commandes));
    }

    @PutMapping("/stocks/{stockId}")
    public ResponseEntity<CatalogueItemDto> updateStock(
            @PathVariable Long stockId,
            @RequestBody UpdateStockRequest req) {
        if (req.quantite() == null || req.quantite() < 0) {
            throw new IllegalArgumentException("La quantité doit être >= 0.");
        }
        Stock existing = stockRepository.findByIdWithDetails(stockId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock introuvable : id=" + stockId));
        stockService.mettreAJourStock(
                existing.getProduit().getProduitId(),
                existing.getPharmacie().getPharmacieId(),
                req.quantite()
        );
        Stock updated = stockRepository.findByIdWithDetails(stockId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock introuvable : id=" + stockId));
        return ResponseEntity.ok(new CatalogueItemDto(
                updated.getStockId(),
                updated.getProduit().getProduitId(),
                updated.getProduit().getNom(),
                updated.getProduit().getDescription(),
                updated.getProduit().getCategorie(),
                updated.getProduit().getUnite(),
                updated.getProduit().getPrix(),
                updated.getPharmacie().getPharmacieId(),
                updated.getPharmacie().getNom(),
                updated.getPharmacie().getAdresse(),
                updated.getPharmacie().getVille(),
                updated.getPharmacie().getTelephone(),
                updated.getQuantiteDispo(),
                updated.getStatut().name()
        ));
    }

    @PostMapping
    public ResponseEntity<CatalogueItemDto> createProduitWithStock(@RequestBody CreateProduitWithStockRequest req) {
        Produit produit = produitService.creer(
                req.nom(),
                req.description(),
                req.categorie(),
                req.unite(),
                req.prix()
        );
        Pharmacie pharmacie = (req.pharmacieId() != null)
                ? pharmacieService.obtenirParId(req.pharmacieId())
                : pharmacieService.listerToutes().stream().findFirst()
                        .orElseThrow(() -> new ResourceNotFoundException("Aucune pharmacie disponible."));
        int qte = (req.quantiteDispo() != null && req.quantiteDispo() >= 0) ? req.quantiteDispo() : 0;
        Stock stock = stockRepository.save(new Stock(produit, pharmacie, qte));

        return ResponseEntity.status(HttpStatus.CREATED).body(new CatalogueItemDto(
                stock.getStockId(),
                produit.getProduitId(),
                produit.getNom(),
                produit.getDescription(),
                produit.getCategorie(),
                produit.getUnite(),
                produit.getPrix(),
                pharmacie.getPharmacieId(),
                pharmacie.getNom(),
                pharmacie.getAdresse(),
                pharmacie.getVille(),
                pharmacie.getTelephone(),
                stock.getQuantiteDispo(),
                stock.getStatut().name()
        ));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProduitDto> getById(@PathVariable Long id) {
        return ResponseEntity.ok(ProduitDto.from(produitService.obtenirParId(id)));
    }
}
