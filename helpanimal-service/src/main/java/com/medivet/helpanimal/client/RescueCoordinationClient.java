package com.medivet.helpanimal.client;

/** Lien HelpAnimal -> RescueCoordinationService (gRPC). */
public interface RescueCoordinationClient {

    /** SC2 : publie une mission ouverte pour un signalement qualifie. Renvoie l'id de mission, ou null si indisponible. */
    String publierMission(long reportId, double latitude, double longitude, int severity, String species);

    /** US23 / RM04 : demande l'affectation de la mission a un intervenant. */
    Assignation assigner(long reportId, long intervenantId, double latitude, double longitude, int severity);

    /** US46 / RM05 : desistement de l'intervenant attribue (rediffusion puis escalade). */
    void refuser(long reportId, long intervenantId, String raison);

    /** US47 : suivi de l'intervention (En cours / Terminee). */
    void mettreAJourStatut(long reportId, Long intervenantId, StatutMission statut);

    record Assignation(Resultat resultat, String missionId, String message) {
    }

    enum Resultat { ATTRIBUEE, DEJA_ATTRIBUEE, REFUSEE, INDISPONIBLE }

    enum StatutMission { EN_COURS, TERMINEE }
}
