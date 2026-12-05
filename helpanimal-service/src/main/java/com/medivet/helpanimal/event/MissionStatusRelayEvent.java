package com.medivet.helpanimal.event;

import com.medivet.helpanimal.client.RescueCoordinationClient.StatutMission;

/**
 * US47 : relais differe (AFTER_COMMIT) de l'etat d'intervention vers RescueCoordinationService.
 *
 * @param reportId      identifiant du signalement concerne
 * @param intervenantId intervenant attribue (peut etre null)
 * @param statut        etat publie cote RescueCoordination (EN_COURS ou TERMINEE)
 */
public record MissionStatusRelayEvent(long reportId, Long intervenantId, StatutMission statut) {
}
