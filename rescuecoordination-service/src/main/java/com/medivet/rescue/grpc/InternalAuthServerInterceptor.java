package com.medivet.rescue.grpc;

import io.grpc.Metadata;
import io.grpc.ServerCall;
import io.grpc.ServerCallHandler;
import io.grpc.ServerInterceptor;
import io.grpc.Status;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Authentification inter-services du serveur gRPC RescueCoordination.
 *
 * <p>Le seul appelant est HelpAnimal, qui présente le jeton interne partagé dans la metadata
 * {@code x-internal-token}. Un appel sans jeton (ou avec un jeton invalide) est rejeté en
 * {@code UNAUTHENTICATED}. Le contrôle est désactivé si aucun jeton n'est configuré
 * ({@code medivet.grpc.internal-token} vide : tests locaux).
 */
@Component
public class InternalAuthServerInterceptor implements ServerInterceptor {

    /** Clé de metadata partagée par tous les clients/serveurs internes. */
    public static final Metadata.Key<String> TOKEN_KEY =
            Metadata.Key.of("x-internal-token", Metadata.ASCII_STRING_MARSHALLER);

    private final String expectedToken;

    public InternalAuthServerInterceptor(
            @Value("${medivet.grpc.internal-token:}") String expectedToken) {
        this.expectedToken = expectedToken;
    }

    @Override
    public <ReqT, RespT> ServerCall.Listener<ReqT> interceptCall(
            ServerCall<ReqT, RespT> call,
            Metadata headers,
            ServerCallHandler<ReqT, RespT> next) {

        if (expectedToken == null || expectedToken.isBlank()) {
            return next.startCall(call, headers);
        }
        if (!expectedToken.equals(headers.get(TOKEN_KEY))) {
            call.close(Status.UNAUTHENTICATED
                    .withDescription("Jeton interne gRPC manquant ou invalide"), new Metadata());
            return new ServerCall.Listener<>() { };
        }
        return next.startCall(call, headers);
    }
}
