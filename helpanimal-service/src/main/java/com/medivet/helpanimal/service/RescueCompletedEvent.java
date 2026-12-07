package com.medivet.helpanimal.service;

/**
 * Un sauvetage vient de passer a Termine : l'animal doit etre enregistre dans PetPass.
 * L'en-tete Authorization de l'appelant est transmis car le listener est asynchrone
 * (le contexte de requete n'y est plus disponible) et PetPass exige un JWT porteur d'un role
 * professionnel (regle P02) : un jeton systeme depourvu de role serait refuse (403).
 */
public record RescueCompletedEvent(Long reportId, String authorization) {
}
