package com.medivet.petpass.client;

/** Vérifie l'identité d'un animal auprès du registre VetInterop. */
public interface VetInteropClient {

    /** Vérifie l'identité d'un animal par sa puce. Renvoie INDISPONIBLE en cas de panne (RM13). */
    IdentiteVerdict verifier(String puce);
}
