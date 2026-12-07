package com.medivet.petpass.client;

/** Verdicts du registre VetInterop (RM10) + INDISPONIBLE quand le registre est injoignable (RM13). */
public enum IdentiteVerdict {
    VERIFIED, NOT_FOUND, INCONSISTENT, UNDETERMINED, INDISPONIBLE
}
