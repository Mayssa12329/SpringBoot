package com.medivet.helpanimal.exception;

import org.springframework.http.HttpStatus;

/** 503 : RescueCoordinationService injoignable (RM13). Le signalement reste a l'etat Qualifie. */
public class RescueIndisponibleException extends ApiException {

    public RescueIndisponibleException() {
        super(HttpStatus.SERVICE_UNAVAILABLE, "RescueCoordinationService injoignable, reessayez plus tard");
    }
}
