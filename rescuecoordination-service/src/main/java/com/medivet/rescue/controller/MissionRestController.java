package com.medivet.rescue.controller;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

import com.medivet.rescue.dto.MissionDto.*;
import com.medivet.rescue.model.Mission;
import com.medivet.rescue.model.MissionEvent;
import com.medivet.rescue.model.MissionEventType;
import com.medivet.rescue.model.MissionStatus;
import com.medivet.rescue.repository.MissionEventRepository;
import com.medivet.rescue.repository.MissionRepository;
import com.medivet.rescue.service.MissionNotification;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/missions")
public class MissionRestController {

    private final MissionRepository missionRepository;
    private final MissionEventRepository eventRepository;
    private final Clock clock;
    private final ApplicationEventPublisher eventPublisher;
    private final RestClient authServiceClient;

    // Intervenants lus depuis auth-service (source reelle) — aucune donnee statique
    public MissionRestController(MissionRepository missionRepository,
                                 MissionEventRepository eventRepository,
                                 Clock clock,
                                 ApplicationEventPublisher eventPublisher,
                                 @Value("${services.auth.url:http://auth-service:8081}") String authServiceUrl) {
        this.missionRepository = missionRepository;
        this.eventRepository = eventRepository;
        this.clock = clock;
        this.eventPublisher = eventPublisher;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2000);
        factory.setReadTimeout(4000);
        this.authServiceClient = RestClient.builder().baseUrl(authServiceUrl).requestFactory(factory).build();
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<MissionResponse> listMissions() {
        return missionRepository.findAll().stream()
            .map(this::toResponse)
            .toList();
    }

    @GetMapping("/kpis")
    @Transactional(readOnly = true)
    public KpiResponse getKpis() {
        long total = missionRepository.count();
        long completed = missionRepository.countByStatus(MissionStatus.COMPLETED);
        long active = Math.max(0, total - completed);
        int available = (int) missionRepository.countByStatus(MissionStatus.ASSIGNED);
        String avgTime = active > 0 ? "6 min" : "--";
        return new KpiResponse(active, available, (int) completed, avgTime);
    }

    @GetMapping("/responders")
    @Transactional(readOnly = true)
    @SuppressWarnings("unchecked")
    public List<ResponderDto> listResponders(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        // Occupations en cours : un intervenant raccorde a une mission ASSIGNED / IN_PROGRESS est "Busy"
        Map<Long, String> busy = new HashMap<>();
        for (Mission m : missionRepository.findAll()) {
            if (m.getIntervenantId() != null
                    && (m.getStatus() == MissionStatus.ASSIGNED || m.getStatus() == MissionStatus.IN_PROGRESS)) {
                busy.put(m.getIntervenantId(), m.getMissionId());
            }
        }

        // Source reelle : auth-service (aucune donnee statique). Jeton propage comme pour HelpAnimal.
        List<Map<String, Object>> vets;
        try {
            RestClient.RequestHeadersSpec<?> request = authServiceClient.get().uri("/api/utilisateurs/veterinaires");
            if (authorization != null && !authorization.isBlank()) {
                request = request.header(HttpHeaders.AUTHORIZATION, authorization);
            }
            vets = request.retrieve().body(List.class);
        } catch (Exception e) {
            return List.of();
        }
        if (vets == null || vets.isEmpty()) {
            return List.of();
        }

        List<ResponderDto> responders = new ArrayList<>();
        for (Map<String, Object> v : vets) {
            if (!(v.get("id") instanceof Number idNum)) continue;
            long id = idNum.longValue();
            String prenom = v.get("prenom") != null ? String.valueOf(v.get("prenom")) : "";
            String nom = v.get("nom") != null ? String.valueOf(v.get("nom")) : "";
            String email = v.get("email") != null ? String.valueOf(v.get("email")) : "";
            String display = ("Dr. " + prenom + " " + nom).trim();
            if (display.equals("Dr.") || display.isBlank()) {
                display = email;
            }
            String missionId = busy.get(id);
            responders.add(new ResponderDto(
                id,
                display,
                "Vétérinaire",
                "assets/images/buddy-avatar.png",
                missionId != null ? "Busy" : "Available",
                missionId != null ? missionId : "Aucune mission"
            ));
        }
        return responders;
    }

    @GetMapping("/events")
    public List<TimelineEventDto> listEvents() {
        return eventRepository.findAll().stream()
            .sorted((a, b) -> b.getOccurredAt().compareTo(a.getOccurredAt()))
            .limit(10)
            .map(e -> new TimelineEventDto(
                e.getId(),
                formatTime(e.getOccurredAt()),
                e.getMessage() != null ? e.getMessage() : "Événement de mission",
                "Événement: " + e.getType().name(),
                e.getType() == MissionEventType.ASSIGNED ? "#10b981" :
                e.getType() == MissionEventType.PUBLISHED ? "#3b82f6" : "#f59e0b",
                e.getOccurredAt()
            ))
            .toList();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<MissionResponse> createMission(@RequestBody MissionCreateRequest req) {
        Instant now = clock.instant();
        long reportId = System.currentTimeMillis() % 1000000;
        double lat = req.latitude() != null ? req.latitude() : 34.747;
        double lng = req.longitude() != null ? req.longitude() : 10.758;
        int sev = "High Priority".equalsIgnoreCase(req.priority()) ? 1 : 2;

        Mission mission = new Mission(reportId, lat, lng, sev, req.species() != null ? req.species() : req.title(), now);

        if (req.responderId() != null) {
            mission.assignTo(req.responderId(), now);
        }

        Mission saved = missionRepository.save(mission);

        MissionEventType eventType = req.responderId() != null ? MissionEventType.ASSIGNED : MissionEventType.PUBLISHED;
        String eventMessage = "Nouvelle mission créée: " + req.title() + " (" + req.location() + ")";
        MissionEvent event = new MissionEvent(
            saved.getId(),
            eventType,
            req.responderId(),
            eventMessage,
            now
        );
        eventRepository.save(event);
        eventPublisher.publishEvent(MissionNotification.of(saved, eventType, req.responderId(), eventMessage, now));

        return ResponseEntity.status(HttpStatus.CREATED).body(toResponse(saved, req.title(), req.location()));
    }

    @PostMapping("/{id}/assign")
    @Transactional
    public ResponseEntity<MissionResponse> assignMission(@PathVariable Long id, @RequestBody AssignRequest req) {
        Mission mission = missionRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Mission non trouvée: " + id));

        Instant now = clock.instant();
        mission.assignTo(req.responderId(), now);
        Mission saved = missionRepository.save(mission);

        String assignMessage = "Mission " + mission.getMissionId() + " assignée à l'intervenant #" + req.responderId();
        MissionEvent event = new MissionEvent(
            saved.getId(),
            MissionEventType.ASSIGNED,
            req.responderId(),
            assignMessage,
            now
        );
        eventRepository.save(event);
        eventPublisher.publishEvent(MissionNotification.of(saved, MissionEventType.ASSIGNED, req.responderId(), assignMessage, now));

        return ResponseEntity.ok(toResponse(saved));
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ResponseEntity<MissionResponse> updateStatus(@PathVariable Long id, @RequestBody StatusUpdateRequest req) {
        Mission mission = missionRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Mission non trouvée: " + id));

        Instant now = clock.instant();
        MissionStatus status = MissionStatus.valueOf(req.status().toUpperCase());
        mission.moveTo(status, now);
        Mission saved = missionRepository.save(mission);

        MissionEventType eventType = status == MissionStatus.COMPLETED
            ? MissionEventType.COMPLETED : MissionEventType.IN_PROGRESS;
        String statusMessage = "Statut mission " + mission.getMissionId() + " mis à jour: " + status;
        MissionEvent event = new MissionEvent(
            saved.getId(),
            eventType,
            mission.getIntervenantId(),
            statusMessage,
            now
        );
        eventRepository.save(event);
        eventPublisher.publishEvent(MissionNotification.of(saved, eventType, mission.getIntervenantId(), statusMessage, now));

        return ResponseEntity.ok(toResponse(saved));
    }

    private MissionResponse toResponse(Mission m) {
        return toResponse(m, null, null);
    }

    private MissionResponse toResponse(Mission m, String customTitle, String customLoc) {
        String title = customTitle != null ? customTitle : (m.getSpecies() != null ? m.getSpecies() : "Incident #" + m.getReportId());
        String location = customLoc != null ? customLoc : "Sfax (" + String.format("%.3f", m.getLatitude()) + ", " + String.format("%.3f", m.getLongitude()) + ")";
        String priority = m.getSeverity() == 1 ? "High Priority" : m.getSeverity() == 2 ? "Medium" : "Low";
        String statusStr = m.getStatus() == MissionStatus.ASSIGNED ? "Assigned" :
                           m.getStatus() == MissionStatus.IN_PROGRESS ? "In Progress" :
                           m.getStatus() == MissionStatus.COMPLETED ? "Completed" : "Pending";

        String img = "assets/images/buddy-avatar.png";
        if (title.toLowerCase().contains("chien") || title.toLowerCase().contains("dog")) {
            img = "assets/images/max-card.png";
        } else if (title.toLowerCase().contains("chat") || title.toLowerCase().contains("cat")) {
            img = "assets/images/luna-card.png";
        }

        return new MissionResponse(
            m.getId(),
            m.getMissionId(),
            m.getReportId(),
            title,
            m.getSpecies(),
            location,
            priority,
            statusStr,
            timeAgo(m.getCreatedAt()),
            new double[] { m.getLatitude(), m.getLongitude() },
            img,
            m.getIntervenantId() != null ? "Intervenant #" + m.getIntervenantId() : null
        );
    }

    private String timeAgo(Instant instant) {
        if (instant == null) return "Récemment";
        long mins = Math.max(1, Duration.between(instant, clock.instant()).toMinutes());
        return mins < 60 ? mins + " min ago" : (mins / 60) + " h ago";
    }

    private String formatTime(Instant instant) {
        if (instant == null) return "--:--";
        return java.time.format.DateTimeFormatter.ofPattern("HH:mm")
            .withZone(java.time.ZoneId.systemDefault())
            .format(instant);
    }
}
