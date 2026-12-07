package com.medivet.vetpharma.repository;

import com.medivet.vetpharma.entity.Reservation;
import com.medivet.vetpharma.enums.StatutReservation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface ReservationRepository extends JpaRepository<Reservation, Long> {

    /** Idempotence RM11 : retrouve une réservation existante par sa clé client. */
    Optional<Reservation> findByIdempotencyKey(String idempotencyKey);

    /**
     * Charge une réservation avec ses relations (produit + pharmacie) initialisées,
     * afin d'éviter une LazyInitializationException lors des contrôles d'appartenance
     * (confirm/refuse/cancel) effectués hors transaction côté contrôleur.
     */
    @Query("SELECT r FROM Reservation r JOIN FETCH r.produit JOIN FETCH r.pharmacie " +
           "WHERE r.reservationId = :id")
    Optional<Reservation> findByIdWithDetails(@Param("id") Long id);

    /** Réservations EN_ATTENTE dont le TTL est dépassé (pour la purge planifiée). */
    @Query("SELECT r FROM Reservation r " +
           "WHERE r.statut = 'EN_ATTENTE' AND r.expirationAt < :now")
    List<Reservation> findExpirees(@Param("now") LocalDateTime now);

    @Query("SELECT r FROM Reservation r JOIN FETCH r.produit JOIN FETCH r.pharmacie ORDER BY r.createdAt DESC")
    List<Reservation> findAllWithDetails();

    @Query("SELECT r FROM Reservation r JOIN FETCH r.produit JOIN FETCH r.pharmacie " +
           "WHERE r.patientId IN :patientIds ORDER BY r.createdAt DESC")
    List<Reservation> findByPatientIdsWithDetails(@Param("patientIds") List<String> patientIds);

    @Query("SELECT r FROM Reservation r JOIN FETCH r.produit JOIN FETCH r.pharmacie " +
           "WHERE r.pharmacie.ownerId = :ownerId ORDER BY r.createdAt DESC")
    List<Reservation> findByPharmacieOwnerIdWithDetails(@Param("ownerId") Long ownerId);

    @Query("SELECT r FROM Reservation r JOIN FETCH r.produit JOIN FETCH r.pharmacie " +
           "WHERE r.pharmacie.pharmacieId = :pharmacieId ORDER BY r.createdAt DESC")
    List<Reservation> findByPharmacieIdWithDetails(@Param("pharmacieId") Long pharmacieId);

    /** Réservations rattachées à une pharmacie (utilisé lors de la suppression de la pharmacie). */
    @Query("SELECT r FROM Reservation r WHERE r.pharmacie.pharmacieId = :pharmacieId")
    List<Reservation> findAllByPharmacieId(@Param("pharmacieId") Long pharmacieId);

    /** Réservations rattachées à un produit (utilisé lors de la suppression du produit). */
    @Query("SELECT r FROM Reservation r WHERE r.produit.produitId = :produitId")
    List<Reservation> findAllByProduitId(@Param("produitId") Long produitId);
}
