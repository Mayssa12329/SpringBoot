package com.medivet.rescue.controller;

import com.medivet.rescue.model.Mission;
import com.medivet.rescue.model.MissionEvent;
import com.medivet.rescue.model.MissionEventType;
import com.medivet.rescue.repository.MissionEventRepository;
import com.medivet.rescue.repository.MissionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class AdminDashboardControllerTest {
    private final MissionRepository missions = mock(MissionRepository.class);
    private final MissionEventRepository events = mock(MissionEventRepository.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-28T12:00:00Z"), ZoneOffset.UTC);
    private final AdminDashboardController controller =
            new AdminDashboardController(missions, events, clock, "dashboard-secret");

    @Test
    void rejectsRequestsWithoutTheInternalToken() {
        assertThrows(ResponseStatusException.class, () -> controller.dashboard(null));
        verifyNoInteractions(missions, events);
    }

    @Test
    void returnsMissionsAndCompletePersistedEventHistory() {
        Mission mission = new Mission(42L, 34.7, 10.7, 1, "Chien", clock.instant());
        mission.assignTo(7L, clock.instant());
        MissionEvent event = new MissionEvent(1L, MissionEventType.ASSIGNED, 7L,
                "Mission attribuée", clock.instant());
        when(missions.findAll()).thenReturn(List.of(mission));
        when(events.findAll()).thenReturn(List.of(event));

        AdminDashboardController.DashboardData result = controller.dashboard("dashboard-secret");

        assertEquals(1, result.missions().size());
        assertEquals("Assigned", result.missions().get(0).status());
        assertEquals(1, result.missionEvents().size());
        assertEquals("Mission attribuée", result.missionEvents().get(0).title());
        verify(missions).findAll();
        verify(events).findAll();
    }
}
