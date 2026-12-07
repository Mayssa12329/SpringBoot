-- ============================================================
-- VetPharma – Ajout du statut REFUSEE aux réservations (Flyway V4)
-- La pharmacie peut refuser une réservation EN_ATTENTE, ce qui
-- restitue le stock réservé.
-- ============================================================
ALTER TABLE reservation DROP CONSTRAINT IF EXISTS reservation_statut_check;
ALTER TABLE reservation ADD CONSTRAINT reservation_statut_check
    CHECK (statut IN ('EN_ATTENTE', 'CONFIRMEE', 'REFUSEE', 'ANNULEE', 'EXPIREE'));
