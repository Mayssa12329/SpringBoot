package com.medivet.vetbooking.repository;

import com.medivet.vetbooking.entity.Vet;
import com.medivet.vetbooking.entity.VetAvailability;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.DayOfWeek;
import java.util.List;

@Repository
public interface VetAvailabilityRepository extends JpaRepository<VetAvailability, Long> {

    List<VetAvailability> findByVet(Vet vet);

    List<VetAvailability> findByVetAndDayOfWeek(Vet vet, DayOfWeek dayOfWeek);

    List<VetAvailability> findByVetAndEnabled(Vet vet, boolean enabled);

    void deleteByVet(Vet vet);
}
