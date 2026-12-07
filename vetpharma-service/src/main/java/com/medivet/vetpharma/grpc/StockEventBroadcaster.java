package com.medivet.vetpharma.grpc;

import com.medivet.vetpharma.entity.Stock;
import com.medivet.vetpharma.grpc.generated.StockResponse;
import io.grpc.stub.ServerCallStreamObserver;
import io.grpc.stub.StreamObserver;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Diffuseur du flux <b>server streaming</b> {@code SuivreStocks} (US34/US36).
 *
 * <p>Contrairement a l'ancienne implementation qui envoyait un instantane puis fermait
 * immediatement le flux, ce composant <b>maintient</b> chaque abonnement ouvert : chaque
 * changement de stock (mise a jour pharmacie, reservation, restitution) est pousse en direct
 * a tous les abonnes concernes.
 *
 * <p>La diffusion intervient apres le commit de la transaction emettrice
 * ({@link TransactionPhase#AFTER_COMMIT}) : un abonne ne voit jamais un etat annule.
 */
@Component
public class StockEventBroadcaster {

    private static final Logger log = LoggerFactory.getLogger(StockEventBroadcaster.class);

    /** Un StreamObserver n'est pas thread-safe : chaque envoi est synchronise sur son abonne. */
    private record Subscriber(ServerCallStreamObserver<StockResponse> observer, long pharmacieId) {

        boolean wants(long eventPharmacieId) {
            return pharmacieId == 0 || pharmacieId == eventPharmacieId;
        }
    }

    private final List<Subscriber> subscribers = new CopyOnWriteArrayList<>();

    /**
     * Abonne un client au flux ; l'abonnement dure jusqu'a annulation cote client.
     *
     * @param pharmacieId 0 = toutes les pharmacies, sinon filtre sur la pharmacie demandee
     */
    public void subscribe(StreamObserver<StockResponse> observer, long pharmacieId) {
        ServerCallStreamObserver<StockResponse> serverObserver =
                (ServerCallStreamObserver<StockResponse>) observer;
        Subscriber subscriber = new Subscriber(serverObserver, pharmacieId);
        serverObserver.setOnCancelHandler(() -> subscribers.remove(subscriber));
        subscribers.add(subscriber);
        log.info("Nouvel abonne au flux des stocks (pharmacieId={}, {} abonne(s) au total)",
                 pharmacieId, subscribers.size());
    }

    public int subscriberCount() {
        return subscribers.size();
    }

    /** Diffusion apres validation en base (ou immediatement hors transaction). */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onStockUpdated(StockUpdatedEvent event) {
        StockResponse stock = event.stock();
        for (Subscriber subscriber : subscribers) {
            if (!subscriber.wants(stock.getPharmacieId())) {
                continue;
            }
            synchronized (subscriber) {
                try {
                    if (subscriber.observer().isCancelled()) {
                        subscribers.remove(subscriber);
                    } else {
                        subscriber.observer().onNext(stock);
                    }
                } catch (RuntimeException e) {
                    log.warn("Abonne deconnecte, retire du flux des stocks : {}", e.getMessage());
                    subscribers.remove(subscriber);
                }
            }
        }
    }

    /** Conversion entite -> message gRPC, partagee avec {@code VetPharmaGrpcService}. */
    public static StockResponse toProto(Stock s) {
        return StockResponse.newBuilder()
                .setStockId(s.getStockId() != null ? s.getStockId() : 0L)
                .setProduitId(s.getProduit() != null && s.getProduit().getProduitId() != null
                        ? s.getProduit().getProduitId() : 0L)
                .setPharmacieId(s.getPharmacie() != null && s.getPharmacie().getPharmacieId() != null
                        ? s.getPharmacie().getPharmacieId() : 0L)
                .setQuantiteDispo(s.getQuantiteDispo())
                .setStatut(s.getStatut().name())
                .build();
    }
}
