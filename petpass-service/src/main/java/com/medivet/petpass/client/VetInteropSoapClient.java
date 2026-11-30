package com.medivet.petpass.client;

import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.ws.client.core.WebServiceTemplate;
import org.springframework.ws.soap.client.SoapFaultClientException;
import com.medivet.petpass.client.soap.generated.VerifyAnimalIdentityRequest;
import com.medivet.petpass.client.soap.generated.VerifyAnimalIdentityResponse;
import com.medivet.petpass.exception.RequeteSoapInvalideException;

/**
 * Client SOAP vers VetInterop (RM10, RM13).
 * - puce inconnue = résultat métier (NOT_FOUND), pas une erreur ;
 * - SOAP Fault client (requête hors XSD) = erreur de contrat, pas de reprise ;
 * - SOAP Fault serveur, timeout, panne = reprises puis circuit breaker puis repli INDISPONIBLE.
 */
@Component
public class VetInteropSoapClient implements VetInteropClient {

    private static final Logger log = LoggerFactory.getLogger(VetInteropSoapClient.class);

    private final WebServiceTemplate webServiceTemplate;

    public VetInteropSoapClient(WebServiceTemplate vetInteropWebServiceTemplate) {
        this.webServiceTemplate = vetInteropWebServiceTemplate;
    }

    @Override
    @Retry(name = "vetinterop", fallbackMethod = "repli")
    @CircuitBreaker(name = "vetinterop")
    public IdentiteVerdict verifier(String puce) {
        VerifyAnimalIdentityRequest requete = new VerifyAnimalIdentityRequest();
        requete.setPuce(puce);
        try {
            VerifyAnimalIdentityResponse reponse =
                    (VerifyAnimalIdentityResponse) webServiceTemplate.marshalSendAndReceive(requete);
            if (reponse == null || reponse.getVerdict() == null) {
                return IdentiteVerdict.UNDETERMINED;
            }
            return IdentiteVerdict.valueOf(reponse.getVerdict().value());
        } catch (SoapFaultClientException fault) {
            String code = fault.getFaultCode() != null ? fault.getFaultCode().getLocalPart() : "";
            if ("Client".equals(code) || "Sender".equals(code)) {
                throw new RequeteSoapInvalideException(fault.getFaultStringOrReason());
            }
            throw fault; // faute serveur : sera réessayée
        }
    }

    /** Repli : le registre est injoignable, l'animal sera enregistré en vérification « en attente ». */
    public IdentiteVerdict repli(String puce, Throwable cause) {
        log.warn("VetInterop indisponible : {}", cause.toString());
        return IdentiteVerdict.INDISPONIBLE;
    }

    /** Surcharge plus spécifique : une requête hors contrat n'est pas masquée par le repli. */
    public IdentiteVerdict repli(String puce, RequeteSoapInvalideException cause) {
        throw cause;
    }
}
