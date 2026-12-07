package com.medivet.vetbooking.exception;

/**
 * Thrown when the authenticated caller is not allowed to act on a resource
 * belonging to another owner (IDOR protection).
 * Mapped to HTTP 403 Forbidden by the global exception handler.
 */
public class ForbiddenException extends RuntimeException {

    public ForbiddenException(String message) {
        super(message);
    }
}
