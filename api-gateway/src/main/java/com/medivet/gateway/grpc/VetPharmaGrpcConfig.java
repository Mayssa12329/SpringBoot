package com.medivet.gateway.grpc;

import com.medivet.vetpharma.grpc.generated.VetPharmaServiceGrpc;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.Metadata;
import io.grpc.stub.MetadataUtils;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.TimeUnit;

/**
 * Canal gRPC sortant du Gateway vers <b>VetPharmaService</b>.
 *
 * <p>C'est le maillon réel de l'architecture « API Gateway → VetPharmaService (gRPC) » :
 * le Gateway n'est plus un simple proxy REST, il appelle réellement VetPharma en gRPC
 * (Unary pour la recherche/disponibilité/réservation, Server Streaming pour SuivreStocks).
 *
 * <p>Un interceptor ajoute un jeton interne en metadata ({@code x-internal-token}) :
 * les serveurs gRPC peuvent ainsi refuser les appels non authentifiés (Gap 5).
 */
@Configuration
public class VetPharmaGrpcConfig {

    private static final Logger log = LoggerFactory.getLogger(VetPharmaGrpcConfig.class);

    private static final Metadata.Key<String> TOKEN_KEY =
            Metadata.Key.of("x-internal-token", Metadata.ASCII_STRING_MARSHALLER);

    private ManagedChannel channel;

    @Bean(destroyMethod = "")
    public ManagedChannel vetPharmaChannel(
            @Value("${vetpharma.grpc.host:localhost}") String host,
            @Value("${vetpharma.grpc.port:9091}") int port,
            @Value("${medivet.grpc.internal-token:local-grpc-internal-token}") String internalToken) {

        this.channel = ManagedChannelBuilder.forAddress(host, port)
                .usePlaintext()                 // réseau Docker interne (TLS non activé, cf. rapport)
                .keepAliveTime(30, TimeUnit.SECONDS)
                .build();

        log.info("Canal gRPC Gateway → VetPharma initialisé sur {}:{}", host, port);
        return channel;
    }

    @Bean
    public VetPharmaServiceGrpc.VetPharmaServiceBlockingStub vetPharmaBlockingStub(
            ManagedChannel vetPharmaChannel,
            @Value("${medivet.grpc.internal-token:local-grpc-internal-token}") String internalToken) {
        Metadata headers = new Metadata();
        headers.put(TOKEN_KEY, internalToken);
        return VetPharmaServiceGrpc.newBlockingStub(vetPharmaChannel)
                .withInterceptors(MetadataUtils.newAttachHeadersInterceptor(headers));
    }

    @Bean
    public VetPharmaServiceGrpc.VetPharmaServiceStub vetPharmaAsyncStub(
            ManagedChannel vetPharmaChannel,
            @Value("${medivet.grpc.internal-token:local-grpc-internal-token}") String internalToken) {
        Metadata headers = new Metadata();
        headers.put(TOKEN_KEY, internalToken);
        return VetPharmaServiceGrpc.newStub(vetPharmaChannel)
                .withInterceptors(MetadataUtils.newAttachHeadersInterceptor(headers));
    }

    @PreDestroy
    public void shutdown() {
        if (channel != null && !channel.isShutdown()) {
            channel.shutdown();
        }
    }
}
