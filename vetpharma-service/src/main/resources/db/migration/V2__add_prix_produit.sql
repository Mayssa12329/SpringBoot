-- ============================================================
-- VetPharma – Ajout du prix unitaire au catalogue produit (Flyway V2)
-- Le prix est optionnel : il reste NULL tant qu'aucune valeur
-- réelle n'est saisie (pas de données statiques).
-- ============================================================
ALTER TABLE produit ADD COLUMN prix NUMERIC(10,2);
