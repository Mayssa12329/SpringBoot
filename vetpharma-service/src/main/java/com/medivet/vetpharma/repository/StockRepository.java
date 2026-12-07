package com.medivet.vetpharma.repository;

import com.medivet.vetpharma.entity.Stock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;

public interface StockRepository extends JpaRepository<Stock, Long> {

    /** Recherche avec verrou pessimiste pour les réservations atomiques. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM Stock s WHERE s.produit.produitId = :produitId AND s.pharmacie.pharmacieId = :pharmacieId")
    Optional<Stock> findByProduitAndPharmacieForUpdate(@Param("produitId")   Long produitId,
                                                       @Param("pharmacieId") Long pharmacieId);

    /** Recherche simple sans verrou (lecture seule). */
    @Query("SELECT s FROM Stock s WHERE s.produit.produitId = :produitId AND s.pharmacie.pharmacieId = :pharmacieId")
    Optional<Stock> findByProduitAndPharmacie(@Param("produitId")   Long produitId,
                                              @Param("pharmacieId") Long pharmacieId);

    @Query("SELECT s FROM Stock s WHERE s.pharmacie.pharmacieId = :pharmacieId")
    List<Stock> findByPharmacieId(@Param("pharmacieId") Long pharmacieId);

    List<Stock> findAll();

    @Query("SELECT s FROM Stock s JOIN FETCH s.produit JOIN FETCH s.pharmacie")
    List<Stock> findAllWithDetails();

    @Query("SELECT s FROM Stock s JOIN FETCH s.produit JOIN FETCH s.pharmacie WHERE s.pharmacie.pharmacieId = :pharmacieId")
    List<Stock> findByPharmacieIdWithDetails(@Param("pharmacieId") Long pharmacieId);

    @Query("SELECT s FROM Stock s JOIN FETCH s.produit JOIN FETCH s.pharmacie WHERE s.pharmacie.ownerId = :ownerId")
    List<Stock> findByPharmacieOwnerIdWithDetails(@Param("ownerId") Long ownerId);

    @Query("SELECT s FROM Stock s JOIN FETCH s.produit JOIN FETCH s.pharmacie WHERE s.stockId = :stockId")
    Optional<Stock> findByIdWithDetails(@Param("stockId") Long stockId);

    @Query("SELECT s FROM Stock s WHERE s.produit.produitId = :produitId")
    List<Stock> findByProduitId(@Param("produitId") Long produitId);
}
