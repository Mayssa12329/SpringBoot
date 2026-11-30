package com.medivet.helpanimal.event;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.medivet.helpanimal.model.Report;
import com.medivet.helpanimal.repository.ReportRepository;
import com.medivet.helpanimal.service.RescueCompletedEvent;

/**
 * Traduit les evenements metier internes de HelpAnimal en messages sur le bus RabbitMQ,
 * une fois la transaction locale validee (AFTER_COMMIT), pour ne jamais notifier un etat non
 * persiste (scenario 19).
 *
 * <ul>
 *   <li>{@link MissionAssignedEvent} -> le veterinaire affecte est averti.</li>
 *   <li>{@link RescueCompletedEvent} -> le proprietaire qui a signale l'animal est averti.</li>
 * </ul>
 *
 * Actif uniquement si {@code medivet.events.enabled=true}.
 */
@Component
@ConditionalOnProperty(name = "medivet.events.enabled", havingValue = "true")
public class MedivetNotificationRelay {

    static final String RK_MISSION_ASSIGNED = "helpanimal.mission.assigned";
    static final String RK_RESCUE_COMPLETED = "helpanimal.rescue.completed";

    private final ReportRepository reportRepository;
    private final MedivetEventPublisher publisher;

    public MedivetNotificationRelay(ReportRepository reportRepository, MedivetEventPublisher publisher) {
        this.reportRepository = reportRepository;
        this.publisher = publisher;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onMissionAssigned(MissionAssignedEvent event) {
        if (event.assigneeId() == null) {
            return;
        }
        Report report = reportRepository.findById(event.reportId()).orElse(null);
        String espece = report == null ? "animal" : report.getSpecies();
        publisher.publish(RK_MISSION_ASSIGNED, new MedivetNotificationEvent(
            "helpanimal.mission.assigned:" + event.reportId() + ":" + event.assigneeId(),
            event.assigneeId(),
            "MISSION_AFFECTEE",
            "Nouvelle mission de sauvetage",
            "Une mission de sauvetage (" + espece + ") vous a ete affectee. Mission " + event.missionId() + ".",
            null));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onRescueCompleted(RescueCompletedEvent event) {
        Report report = reportRepository.findById(event.reportId()).orElse(null);
        if (report == null) {
            return;
        }
        publisher.publish(RK_RESCUE_COMPLETED, new MedivetNotificationEvent(
            "helpanimal.rescue.completed:" + event.reportId(),
            report.getReporterId(),
            "SAUVETAGE_TERMINE",
            "Sauvetage termine",
            "L'animal (" + report.getSpecies() + ") que vous avez signale a ete pris en charge et le sauvetage est termine.",
            null));
    }
}
