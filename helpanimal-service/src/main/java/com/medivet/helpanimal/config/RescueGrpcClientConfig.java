package com.medivet.helpanimal.config;

import com.medivet.rescue.grpc.RescueCoordinationGrpc;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.Metadata;
import io.grpc.stub.MetadataUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Canal gRPC vers RescueCoordinationService (RM13 : deadline 3 s sur chaque appel). */
@Configuration
public class RescueGrpcClientConfig {

    /** Clé de metadata partagée avec le serveur RescueCoordination (Gap 5). */
    private static final Metadata.Key<String> TOKEN_KEY =
            Metadata.Key.of("x-internal-token", Metadata.ASCII_STRING_MARSHALLER);

    @Bean(destroyMethod = "shutdownNow")
    public ManagedChannel rescueChannel(@Value("${rescue.grpc.host}") String host,
                                        @Value("${rescue.grpc.port}") int port) {
        return ManagedChannelBuilder.forAddress(host, port).usePlaintext().build();
    }

    /**
     * Stub de base pour les appels unaires (RM13). Le deadline de 3 s est applique a chaque
     * appel dans {@link com.medivet.helpanimal.client.GrpcRescueCoordinationClient} : un deadline
     * fixe sur un bean singleton expirerait definitivement 3 s apres le demarrage.
     */
    @Bean
    public RescueCoordinationGrpc.RescueCoordinationBlockingStub rescueBlockingStub(
            ManagedChannel rescueChannel,
            @Value("${medivet.grpc.internal-token:}") String internalToken) {
        return authenticated(RescueCoordinationGrpc.newBlockingStub(rescueChannel), internalToken);
    }

    /**
     * Stub dedie au flux {@code WatchMissions} (scenario 10) : pas de deadline, car le server
     * streaming reste ouvert durablement pour relayer les changements d'etat des missions.
     */
    @Bean
    public RescueCoordinationGrpc.RescueCoordinationBlockingStub rescueWatchStub(
            ManagedChannel rescueChannel,
            @Value("${medivet.grpc.internal-token:}") String internalToken) {
        return authenticated(RescueCoordinationGrpc.newBlockingStub(rescueChannel), internalToken);
    }

    /** Ajoute le jeton interne en metadata si celui-ci est configure (Gap 5). */
    private static RescueCoordinationGrpc.RescueCoordinationBlockingStub authenticated(
            RescueCoordinationGrpc.RescueCoordinationBlockingStub stub, String internalToken) {
        if (internalToken == null || internalToken.isBlank()) {
            return stub;
        }
        Metadata headers = new Metadata();
        headers.put(TOKEN_KEY, internalToken);
        return stub.withInterceptors(MetadataUtils.newAttachHeadersInterceptor(headers));
    }
}
