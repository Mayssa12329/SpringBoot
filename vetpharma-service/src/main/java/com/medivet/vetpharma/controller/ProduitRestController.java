package com.medivet.vetpharma.controller;

import com.medivet.vetpharma.dto.PharmacieDto;
import com.medivet.vetpharma.dto.ProduitDto;
import com.medivet.vetpharma.dto.ReservationDto;
import com.medivet.vetpharma.entity.Pharmacie;
import com.medivet.vetpharma.entity.Produit;
import com.medivet.vetpharma.entity.Reservation;
import com.medivet.vetpharma.entity.Stock;
import com.medivet.vetpharma.enums.StatutReservation;
import com.medivet.vetpharma.enums.StatutStock;
import com.medivet.vetpharma.exception.ResourceNotFoundException;
import com.medivet.vetpharma.repository.ReservationRepository;
import com.medivet.vetpharma.repository.StockRepository;
import com.medivet.vetpharma.security.VetPharmaUser;
import com.medivet.vetpharma.service.PharmacieService;
import com.medivet.vetpharma.service.ProduitService;
import com.medivet.vetpharma.service.ReservationService;
import com.medivet.vetpharma.service.StockService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Objects;
import java.util.Set;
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
            String statut,
            Long pharmacieOwnerId,
            String imageUrl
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
            String produitImageUrl,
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
    public ResponseEntity<List<CatalogueItemDto>> getCatalogue(
            @AuthenticationPrincipal VetPharmaUser caller,
            @RequestParam(required = false) Long pharmacieId,
            @RequestParam(required = false, defaultValue = "false") boolean mine) {
        List<Stock> stocks;
        if (mine && caller != null && caller.isPharmacie()) {
            stocks = caller.id() == null ? List.of() : stockRepository.findByPharmacieOwnerIdWithDetails(caller.id());
        } else if (pharmacieId != null) {
            stocks = stockRepository.findByPharmacieIdWithDetails(pharmacieId);
        } else {
            stocks = stockRepository.findAllWithDetails();
        }
        return ResponseEntity.ok(stocks.stream().map(this::toCatalogueItem).toList());
    }

    public record CreatePharmacieRequest(
            String nom,
            String adresse,
            String ville,
            String telephone
    ) {}

    @GetMapping("/pharmacies")
    public ResponseEntity<List<PharmacieDto>> getPharmacies(
            @AuthenticationPrincipal VetPharmaUser caller,
            @RequestParam(required = false) String ville,
            @RequestParam(required = false, defaultValue = "false") boolean mine) {
        List<Pharmacie> source;
        if (mine && caller != null && caller.isPharmacie()) {
            source = caller.id() == null ? List.of() : pharmacieService.listerParProprietaire(caller.id());
        } else if (ville != null && !ville.isBlank()) {
            source = pharmacieService.listerParVille(ville);
        } else {
            source = pharmacieService.listerToutes();
        }
        return ResponseEntity.ok(source.stream().map(PharmacieDto::from).toList());
    }

    @PostMapping(value = "/pharmacies", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PharmacieDto> createPharmacie(
            @AuthenticationPrincipal VetPharmaUser caller,
            @RequestBody CreatePharmacieRequest req) {
        return createPharmacie(caller, req, null);
    }

    @PostMapping(value = "/pharmacies", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<PharmacieDto> createPharmacieWithImage(
            @AuthenticationPrincipal VetPharmaUser caller,
            @RequestPart("pharmacie") CreatePharmacieRequest req,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        return createPharmacie(caller, req, image);
    }

    private ResponseEntity<PharmacieDto> createPharmacie(
            VetPharmaUser caller,
            CreatePharmacieRequest req,
            MultipartFile image) {
        requirePharmacieOrAdmin(caller);
        Long ownerId = (caller != null && caller.isPharmacie()) ? caller.id() : null;
        ImagePayload payload = readImage(image);
        Pharmacie created = pharmacieService.creer(
                req.nom(),
                req.adresse(),
                req.ville(),
                req.telephone(),
                ownerId,
                payload.data(),
                payload.contentType()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(PharmacieDto.from(created));
    }

    @PutMapping(value = "/pharmacies/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PharmacieDto> updatePharmacie(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long id,
            @RequestBody CreatePharmacieRequest req) {
        return updatePharmacie(caller, id, req, null);
    }

    @PutMapping(value = "/pharmacies/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<PharmacieDto> updatePharmacieWithImage(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long id,
            @RequestPart("pharmacie") CreatePharmacieRequest req,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        return updatePharmacie(caller, id, req, image);
    }

    private ResponseEntity<PharmacieDto> updatePharmacie(
            VetPharmaUser caller,
            Long id,
            CreatePharmacieRequest req,
            MultipartFile image) {
        requirePharmacieOrAdmin(caller);
        Pharmacie existing = pharmacieService.obtenirParId(id);
        verifyPharmacieOwnership(caller, existing);
        ImagePayload payload = readImage(image);
        Pharmacie updated = pharmacieService.mettreAJour(
                id,
                req.nom(),
                req.adresse(),
                req.ville(),
                req.telephone(),
                payload.data(),
                payload.contentType()
        );
        return ResponseEntity.ok(PharmacieDto.from(updated));
    }

    @DeleteMapping("/pharmacies/{id}")
    public ResponseEntity<Void> deletePharmacie(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long id) {
        requirePharmacieOrAdmin(caller);
        Pharmacie existing = pharmacieService.obtenirParId(id);
        verifyPharmacieOwnership(caller, existing);
        pharmacieService.supprimer(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reservations")
    public ResponseEntity<ReservationDto> createReservation(
            @AuthenticationPrincipal VetPharmaUser caller,
            @RequestBody CreateReservationRequest req) {
        if (caller != null && caller.isPharmacie()) {
            throw new AccessDeniedException("Un compte pharmacie ne peut pas soumettre de réservation client.");
        }
        String key = (req.idempotencyKey() != null && !req.idempotencyKey().isBlank())
                ? req.idempotencyKey()
                : UUID.randomUUID().toString();
        int qte = (req.quantite() != null && req.quantite() > 0) ? req.quantite() : 1;
        String patientId;
        if (caller != null && caller.id() != null && !caller.isAdmin()) {
            patientId = String.valueOf(caller.id());
        } else {
            patientId = (req.patientId() != null && !req.patientId().isBlank()) ? req.patientId() : "guest";
        }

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
            @AuthenticationPrincipal VetPharmaUser caller,
            @RequestParam(required = false) String patientId,
            @RequestParam(required = false) Long pharmacieId) {
        if (caller == null) {
            throw new AccessDeniedException("Authentification requise.");
        }
        List<Reservation> source;
        if (caller.isPharmacie()) {
            if (pharmacieId != null) {
                Pharmacie p = pharmacieService.obtenirParId(pharmacieId);
                verifyPharmacieOwnership(caller, p);
                source = reservationRepository.findByPharmacieIdWithDetails(pharmacieId);
            } else {
                source = caller.id() == null ? List.of() : reservationRepository.findByPharmacieOwnerIdWithDetails(caller.id());
            }
        } else if (caller.isAdmin()) {
            if (patientId != null && !patientId.isBlank()) {
                List<String> keys = java.util.Arrays.stream(patientId.split(","))
                        .map(String::trim)
                        .filter(s -> !s.isEmpty())
                        .toList();
                source = keys.isEmpty() ? List.of() : reservationRepository.findByPatientIdsWithDetails(keys);
            } else if (pharmacieId != null) {
                source = reservationRepository.findByPharmacieIdWithDetails(pharmacieId);
            } else {
                source = reservationRepository.findAllWithDetails();
            }
        } else {
            List<String> keys = new java.util.ArrayList<>();
            if (caller.id() != null) keys.add(String.valueOf(caller.id()));
            if (caller.email() != null && !caller.email().isBlank()) keys.add(caller.email());
            source = keys.isEmpty() ? List.of() : reservationRepository.findByPatientIdsWithDetails(keys);
        }

        List<ReservationItemDto> items = source
                .stream()
                .map(r -> new ReservationItemDto(
                        r.getReservationId(),
                        r.getProduit().getProduitId(),
                        r.getProduit().getNom(),
                        r.getProduit().getCategorie(),
                        r.getProduit().getUnite(),
                        imageDataUrl(r.getProduit()),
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
    public ResponseEntity<ReservationDto> confirmReservation(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long id) {
        requirePharmacieOrAdmin(caller);
        Reservation existing = reservationRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation introuvable : id=" + id));
        verifyPharmacieOwnership(caller, existing.getPharmacie());
        return ResponseEntity.ok(ReservationDto.from(reservationService.confirmer(id)));
    }

    @PatchMapping("/reservations/{id}/refuse")
    public ResponseEntity<ReservationDto> refuseReservation(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long id) {
        requirePharmacieOrAdmin(caller);
        Reservation existing = reservationRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation introuvable : id=" + id));
        verifyPharmacieOwnership(caller, existing.getPharmacie());
        return ResponseEntity.ok(ReservationDto.from(reservationService.refuser(id)));
    }

    @PatchMapping("/reservations/{id}/cancel")
    public ResponseEntity<ReservationDto> cancelReservation(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long id) {
        if (caller == null) {
            throw new AccessDeniedException("Authentification requise.");
        }
        Reservation existing = reservationRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation introuvable : id=" + id));
        boolean isOwnerRequester = (caller.id() != null && Objects.equals(existing.getPatientId(), String.valueOf(caller.id())))
                || (caller.email() != null && caller.email().equalsIgnoreCase(existing.getPatientId()));
        boolean isPharmacyOwner = caller.isPharmacie()
                && caller.id() != null
                && Objects.equals(existing.getPharmacie().getOwnerId(), caller.id());
        if (!caller.isAdmin() && !isOwnerRequester && !isPharmacyOwner) {
            throw new AccessDeniedException("Vous n'êtes pas autorisé à annuler cette réservation.");
        }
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
            long quantiteTotale,
            long produitsEnRupture,
            long stockFaible,
            long reservationsEnAttente,
            long commandesDuMois
    ) {}

    @GetMapping("/stats")
    public ResponseEntity<StockStatsDto> getStats(
            @AuthenticationPrincipal VetPharmaUser caller,
            @RequestParam(required = false) Long pharmacieId) {
        List<Stock> stocks;
        List<Reservation> reservations;
        if (caller != null && caller.isPharmacie()) {
            if (pharmacieId != null) {
                Pharmacie p = pharmacieService.obtenirParId(pharmacieId);
                verifyPharmacieOwnership(caller, p);
                stocks = stockRepository.findByPharmacieIdWithDetails(pharmacieId);
                reservations = reservationRepository.findByPharmacieIdWithDetails(pharmacieId);
            } else {
                stocks = caller.id() == null ? List.of() : stockRepository.findByPharmacieOwnerIdWithDetails(caller.id());
                reservations = caller.id() == null ? List.of() : reservationRepository.findByPharmacieOwnerIdWithDetails(caller.id());
            }
        } else if (pharmacieId != null) {
            stocks = stockRepository.findByPharmacieIdWithDetails(pharmacieId);
            reservations = reservationRepository.findByPharmacieIdWithDetails(pharmacieId);
        } else {
            stocks = stockRepository.findAllWithDetails();
            reservations = reservationRepository.findAllWithDetails();
        }

        long totalProduits = (caller != null && caller.isPharmacie()) || pharmacieId != null
                ? stocks.stream().map(s -> s.getProduit().getProduitId()).distinct().count()
                : produitService.listerTous().size();
        long quantiteTotale = stocks.stream().mapToLong(Stock::getQuantiteDispo).sum();
        long produitsEnRupture = stocks.stream()
                .filter(s -> s.getStatut() == StatutStock.RUPTURE || s.getQuantiteDispo() == 0)
                .count();
        long stockFaible = stocks.stream()
                .filter(s -> s.getStatut() == StatutStock.FAIBLE)
                .count();
        long reservationsEnAttente = reservations.stream()
                .filter(r -> r.getStatut() == StatutReservation.EN_ATTENTE && !r.estExpiree())
                .count();
        LocalDateTime monthStart = LocalDate.now().withDayOfMonth(1).atStartOfDay();
        long commandesDuMois = reservations.stream()
                .filter(r -> r.getCreatedAt() != null && !r.getCreatedAt().isBefore(monthStart))
                .count();

        return ResponseEntity.ok(new StockStatsDto(
                totalProduits,
                quantiteTotale,
                produitsEnRupture,
                stockFaible,
                reservationsEnAttente,
                commandesDuMois
        ));
    }

    @PutMapping("/stocks/{stockId}")
    public ResponseEntity<CatalogueItemDto> updateStock(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long stockId,
            @RequestBody UpdateStockRequest req) {
        requirePharmacieOrAdmin(caller);
        if (req.quantite() == null || req.quantite() < 0) {
            throw new IllegalArgumentException("La quantité doit être >= 0.");
        }
        Stock existing = stockRepository.findByIdWithDetails(stockId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock introuvable : id=" + stockId));
        verifyPharmacieOwnership(caller, existing.getPharmacie());
        stockService.mettreAJourStock(
                existing.getProduit().getProduitId(),
                existing.getPharmacie().getPharmacieId(),
                req.quantite()
        );
        Stock updated = stockRepository.findByIdWithDetails(stockId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock introuvable : id=" + stockId));
        return ResponseEntity.ok(toCatalogueItem(updated));
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CatalogueItemDto> createProduitWithStock(
            @AuthenticationPrincipal VetPharmaUser caller,
            @RequestBody CreateProduitWithStockRequest req) {
        return createProduitWithStock(caller, req, null);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CatalogueItemDto> createProduitWithStockWithImage(
            @AuthenticationPrincipal VetPharmaUser caller,
            @RequestPart("produit") CreateProduitWithStockRequest req,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        return createProduitWithStock(caller, req, image);
    }

    private ResponseEntity<CatalogueItemDto> createProduitWithStock(
            VetPharmaUser caller,
            CreateProduitWithStockRequest req,
            MultipartFile image) {
        requirePharmacieOrAdmin(caller);
        if (req.prix() != null && req.prix().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Le prix doit être positif ou nul.");
        }
        if (req.quantiteDispo() == null || req.quantiteDispo() < 0) {
            throw new IllegalArgumentException("Le stock initial doit être >= 0.");
        }

        Pharmacie pharmacie;
        if (req.pharmacieId() != null) {
            pharmacie = pharmacieService.obtenirParId(req.pharmacieId());
            verifyPharmacieOwnership(caller, pharmacie);
        } else if (caller.isPharmacie()) {
            pharmacie = caller.id() == null ? null : pharmacieService.listerParProprietaire(caller.id()).stream().findFirst().orElse(null);
            if (pharmacie == null) {
                throw new IllegalStateException("Vous devez d'abord créer votre pharmacie avant d'ajouter un produit.");
            }
        } else {
            pharmacie = pharmacieService.listerToutes().stream().findFirst()
                    .orElseThrow(() -> new ResourceNotFoundException("Aucune pharmacie disponible."));
        }

        ImagePayload payload = readImage(image);

        Produit produit = produitService.creer(
                req.nom(),
                req.description(),
                req.categorie(),
                req.unite(),
                req.prix(),
                payload.data(),
                payload.contentType()
        );
        Stock stock = stockRepository.save(new Stock(produit, pharmacie, req.quantiteDispo()));

        return ResponseEntity.status(HttpStatus.CREATED).body(toCatalogueItem(stock));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProduitDto> getById(@PathVariable Long id) {
        return ResponseEntity.ok(ProduitDto.from(produitService.obtenirParId(id)));
    }

    /** Modifie un produit existant (nom, catégorie, unité, prix, description). */
    @PutMapping(value = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ProduitDto> updateProduit(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long id,
            @RequestBody CreateProduitWithStockRequest req) {
        return updateProduit(caller, id, req, null);
    }

    /** Modifie un produit existant avec remplacement facultatif de son image. */
    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ProduitDto> updateProduitWithImage(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long id,
            @RequestPart("produit") CreateProduitWithStockRequest req,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        return updateProduit(caller, id, req, image);
    }

    private ResponseEntity<ProduitDto> updateProduit(
            VetPharmaUser caller,
            Long id,
            CreateProduitWithStockRequest req,
            MultipartFile image) {
        requirePharmacieOrAdmin(caller);
        verifyProduitOwnership(caller, id);
        if (req.prix() != null && req.prix().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Le prix doit être positif ou nul.");
        }
        ImagePayload payload = readImage(image);
        Produit updated = produitService.modifier(
                id,
                req.nom(),
                req.description(),
                req.categorie(),
                req.unite(),
                req.prix(),
                payload.data(),
                payload.contentType()
        );
        return ResponseEntity.ok(ProduitDto.from(updated));
    }

    /** Supprime un produit ainsi que ses stocks et réservations associés. */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteProduit(
            @AuthenticationPrincipal VetPharmaUser caller,
            @PathVariable Long id) {
        requirePharmacieOrAdmin(caller);
        verifyProduitOwnership(caller, id);
        produitService.supprimer(id);
        return ResponseEntity.noContent().build();
    }

    private CatalogueItemDto toCatalogueItem(Stock s) {
        return new CatalogueItemDto(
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
                s.getStatut().name(),
                s.getPharmacie().getOwnerId(),
                imageDataUrl(s.getProduit())
        );
    }

    private String imageDataUrl(Produit produit) {
        byte[] imageData = produit.getImageData();
        if (imageData == null || imageData.length == 0 || produit.getImageContentType() == null) {
            return null;
        }
        return "data:" + produit.getImageContentType() + ";base64," + Base64.getEncoder().encodeToString(imageData);
    }

    /** Contenu binaire d'une image multipart validée (type MIME + taille). */
    private record ImagePayload(byte[] data, String contentType) {}

    /**
     * Valide puis lit l'image transmise par le frontend (JPG, PNG, WEBP ou GIF, 5 Mo maximum).
     * Retourne un contenu vide lorsque aucune image n'est fournie.
     */
    private ImagePayload readImage(MultipartFile image) {
        if (image == null || image.isEmpty()) {
            return new ImagePayload(null, null);
        }
        String contentType = image.getContentType();
        Set<String> acceptedTypes = Set.of("image/jpeg", "image/png", "image/webp", "image/gif");
        if (contentType == null || !acceptedTypes.contains(contentType.toLowerCase())) {
            throw new IllegalArgumentException("Format d'image non accepté. Utilisez JPG, PNG, WEBP ou GIF.");
        }
        if (image.getSize() > 5L * 1024 * 1024) {
            throw new IllegalArgumentException("L'image ne doit pas dépasser 5 Mo.");
        }
        try {
            return new ImagePayload(image.getBytes(), contentType);
        } catch (IOException exception) {
            throw new IllegalArgumentException("Impossible de lire l'image envoyée.", exception);
        }
    }

    /** Vérifie que le produit appartient à une pharmacie du compte connecté (ou compte admin). */
    private void verifyProduitOwnership(VetPharmaUser caller, Long produitId) {
        if (caller != null && caller.isAdmin()) {
            return;
        }
        if (caller == null || caller.id() == null) {
            throw new AccessDeniedException("Action réservée aux comptes pharmacie ou administrateur.");
        }
        boolean owned = stockRepository.findByPharmacieOwnerIdWithDetails(caller.id())
                .stream()
                .anyMatch(s -> Objects.equals(s.getProduit().getProduitId(), produitId));
        if (!owned) {
            throw new AccessDeniedException("Ce produit n'appartient pas au compte connecté.");
        }
    }

    private void requirePharmacieOrAdmin(VetPharmaUser caller) {
        if (caller == null || (!caller.isPharmacie() && !caller.isAdmin())) {
            throw new AccessDeniedException("Action réservée aux comptes pharmacie ou administrateur.");
        }
    }

    private void verifyPharmacieOwnership(VetPharmaUser caller, Pharmacie pharmacie) {
        if (caller != null && caller.isAdmin()) {
            return;
        }
        if (caller == null || caller.id() == null || !Objects.equals(pharmacie.getOwnerId(), caller.id())) {
            throw new AccessDeniedException("Cette pharmacie n'appartient pas au compte connecté.");
        }
    }
}
