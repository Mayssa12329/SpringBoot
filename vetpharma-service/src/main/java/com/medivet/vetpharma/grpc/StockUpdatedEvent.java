package com.medivet.vetpharma.grpc;

import com.medivet.vetpharma.grpc.generated.StockResponse;

/**
 * Evenement applicatif publie lorsqu'un niveau de stock change (mise a jour directe,
 * reservation ou restitution). Le porteur transporte deja le message gRPC pret a emettre,
 * de sorte que l'entite JPA (avec associations LAZY) n'est plus touchee apres le commit.
 */
public record StockUpdatedEvent(StockResponse stock) {
}
