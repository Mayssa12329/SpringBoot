package com.medivet.petpass.event;

import java.time.LocalDate;

/**
 * Signale qu'un rappel de vaccination doit etre programme (scenario 4).
 * Publie dans la transaction puis relaie sur le bus une fois l'acte persiste (RM14).
 */
public record VaccinationReminderEvent(
    Long animalId,
    Long vaccinationId,
    String vaccineName,
    LocalDate nextDueDate,
    Long ownerId) {
}
