package com.medivet.petpass.exception;

/** SOAP Fault de type client (requête hors contrat XSD) : inutile de réessayer. */
public class RequeteSoapInvalideException extends RuntimeException {
    public RequeteSoapInvalideException(String message) {
        super(message);
    }
}
