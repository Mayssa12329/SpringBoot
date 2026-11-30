package com.medivet.helpanimal.event;

/** Une mission vient d'etre attribuee a un intervenant (US23) : le veterinaire doit etre notifie. */
public record MissionAssignedEvent(Long reportId, Long assigneeId, String missionId) {
}
