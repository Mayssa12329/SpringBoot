package com.medivet.vetbooking.repository;

import com.medivet.vetbooking.entity.Vet;
import com.medivet.vetbooking.entity.VetAvailabilityException;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface VetAvailabilityExceptionRepository extends JpaRepository<VetAvailabilityException, Long> {

    List<VetAvailabilityException> findByVet(Vet vet);

    Optional<VetAvailabilityException> findByVetAndDate(Vet vet, LocalDate date);

    @Query("SELECT e FROM VetAvailabilityException e WHERE e.vet = :vet AND e.date >= :from AND e.date <= :to")
    List<VetAvailabilityException> findByVetAndDateRange(
            @Param("vet") Vet vet,
            @Param("from") LocalDate from,
            @Param("to") LocalDate to
    );

    void deleteByVet(Vet vet);
}
