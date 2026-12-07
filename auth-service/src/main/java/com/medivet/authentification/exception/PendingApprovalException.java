package com.medivet.authentification.exception;

/**
 * Exception levée lorsqu'un utilisateur (ex : vétérinaire) tente de se connecter
 * alors que son compte n'a pas encore été validé par un administrateur.
 */
public class PendingApprovalException extends RuntimeException {
    public PendingApprovalException(String message) {
        super(message);
    }
}
