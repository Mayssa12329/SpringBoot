package com.medivet.helpanimal.support;

import com.medivet.helpanimal.client.RescueCoordinationClient;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/**
 * Faux client HelpAnimal -> RescueCoordinationService pour les tests d'integration.
 * <p>
 * Le service de production n'utilise que le vrai lien gRPC
 * ({@link com.medivet.helpanimal.client.GrpcRescueCoordinationClient}). Les tests d'integration
 * n'ont pas de serveur gRPC vivant : ils importent cette configuration pour remplacer le client
 * par un faux bean en memoire, ce qui garde les tests deterministes sans modifier le code de
 * production.
 * </p>
 */
@TestConfiguration
public class FakeRescueCoordinationConfig {

    @Bean
    @Primary
    public RescueCoordinationClient fakeRescueCoordinationClient() {
        return new RescueCoordinationClient() {
            @Override
            public String publierMission(long reportId, double latitude, double longitude,
                                         int severity, String species) {
                return "MISSION-" + reportId;
            }

            @Override
            public Assignation assigner(long reportId, long intervenantId, double latitude,
                                        double longitude, int severity) {
                // L'arbitrage reel est fait par RescueCoordinationService ; le verrou optimiste
                // local reste le garde-fou teste par RM04 (une seule acceptation gagne).
                return new Assignation(Resultat.ATTRIBUEE, "MISSION-" + reportId, "ok");
            }

            @Override
            public void refuser(long reportId, long intervenantId, String raison) {
                // Sans effet dans les tests.
            }

            @Override
            public void mettreAJourStatut(long reportId, Long intervenantId, StatutMission statut) {
                // Sans effet dans les tests.
            }
        };
    }
}
