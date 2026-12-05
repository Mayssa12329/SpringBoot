-- Animal associé à une réservation (nullable : une réservation vétérinaire n'a pas d'animal)
ALTER TABLE reservation ADD COLUMN animal_id VARCHAR(100);
