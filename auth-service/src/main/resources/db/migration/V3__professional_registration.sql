ALTER TABLE utilisateurs
    ADD COLUMN IF NOT EXISTS role_demande VARCHAR(32),
    ADD COLUMN IF NOT EXISTS statut_validation_professionnelle VARCHAR(24),
    ADD COLUMN IF NOT EXISTS justificatif_professionnel VARCHAR(255);

UPDATE utilisateurs
SET role_demande = COALESCE(role_demande, CASE
        WHEN COALESCE(demande_veterinaire, FALSE) AND role <> 'VETERINAIRE' THEN 'VETERINAIRE'
        WHEN role IN ('VETERINAIRE', 'PHARMACIE') THEN role
        ELSE NULL
    END),
    statut_validation_professionnelle = COALESCE(statut_validation_professionnelle, CASE
        WHEN COALESCE(demande_veterinaire, FALSE) AND role <> 'VETERINAIRE' THEN 'EN_ATTENTE'
        WHEN role IN ('VETERINAIRE', 'PHARMACIE') THEN 'APPROUVEE'
        ELSE 'NON_REQUISE'
    END)
WHERE statut_validation_professionnelle IS NULL;

ALTER TABLE utilisateurs
    DROP CONSTRAINT IF EXISTS utilisateurs_role_demande_check;
ALTER TABLE utilisateurs
    ADD CONSTRAINT utilisateurs_role_demande_check
    CHECK (role_demande IS NULL OR role_demande IN ('VETERINAIRE', 'PHARMACIE'));

ALTER TABLE utilisateurs
    DROP CONSTRAINT IF EXISTS utilisateurs_statut_validation_professionnelle_check;
ALTER TABLE utilisateurs
    ADD CONSTRAINT utilisateurs_statut_validation_professionnelle_check
    CHECK (statut_validation_professionnelle IN ('NON_REQUISE', 'EN_ATTENTE', 'APPROUVEE', 'REFUSEE'));
