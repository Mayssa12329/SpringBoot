package com.medivet.adoptanimal.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.medivet.adoptanimal.model.DecisionHistorique;

import java.util.List;

public interface DecisionHistoriqueRepository extends JpaRepository<DecisionHistorique, Long> {

    List<DecisionHistorique> findByEntiteAndEntiteIdOrderByCreatedAtAsc(String entite, Long entiteId);
}
