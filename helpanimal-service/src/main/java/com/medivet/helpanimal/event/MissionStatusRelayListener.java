package com.medivet.helpanimal.event;

import com.medivet.helpanimal.client.RescueCoordinationClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * US47 : relaie l'etat d'intervention vers RescueCoordinationService apres validation locale.
 *
 * <p>Le relais est volontairement differé ({@link TransactionPhase#AFTER_COMMIT}) : rescue
 * rediffuse le changement d'etat sur le flux gRPC {@code WatchMissions}, que
 * {@code MissionStatusStreamConsumer} reapplique au signalement. Envoye avant le commit, ce retour
 * concurrent faisait echouer la transaction locale en verrou optimiste (409) alors que l'etat etait
 * deja applique. Apres commit, le consommateur voit l'etat cible et ignore l'evenement.</p>
 */
@Component
public class MissionStatusRelayListener {

    private final RescueCoordinationClient rescueCoordinationClient;

    public MissionStatusRelayListener(RescueCoordinationClient rescueCoordinationClient) {
        this.rescueCoordinationClient = rescueCoordinationClient;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onMissionStatus(MissionStatusRelayEvent event) {
        rescueCoordinationClient.mettreAJourStatut(event.reportId(), event.intervenantId(), event.statut());
    }
}
