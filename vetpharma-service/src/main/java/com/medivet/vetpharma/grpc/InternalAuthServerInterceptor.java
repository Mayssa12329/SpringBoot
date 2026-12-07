package com.medivet.vetpharma.grpc;

import io.grpc.Metadata;
import io.grpc.ServerCall;
import io.grpc.ServerCallHandler;
import io.grpc.ServerInterceptor;
import io.grpc.Status;
import net.devh.boot.grpc.server.interceptor.GrpcGlobalServerInterceptor;
import org.springframework.beans.factory.annotation.Value;

/**
 * Authentification inter-services du serveur gRPC VetPharma.
 *
 * <p>Chaque appelant (aujourd'hui l'API Gateway) doit présenter un jeton interne partagé
 * dans la metadata {@code x-internal-token}. Sans jeton (ou jeton invalide), l'appel est
 * rejeté avec {@code UNAUTHENTICATED} — la surface gRPC n'est donc plus ouverte à tous.
 *
 * <p>Le jeton est fourni par la propriété {@code medivet.grpc.internal-token}
 * (variable d'environnement {@code GRPC_INTERNAL_TOKEN}). S'il n'est pas configuré
 * (tests locaux), le contrôle est désactivé pour ne pas casser les canaux in-process.
 */
@GrpcGlobalServerInterceptor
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
            // Authentification inter-services désactivée (dev/tests)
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
