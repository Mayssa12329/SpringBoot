-- Registre des puces (RM10). statut : VERIFIE | INCOHERENT | INDETERMINE
CREATE TABLE registre_puce (
    puce        VARCHAR(15)  PRIMARY KEY,
    nom_animal  VARCHAR(100),
    espece      VARCHAR(50),
    statut      VARCHAR(20)  NOT NULL,
    message     VARCHAR(255),
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_registre_statut CHECK (statut IN ('VERIFIE', 'INCOHERENT', 'INDETERMINE'))
);
