package com.medivet.adoptanimal.controller;

import com.medivet.adoptanimal.dto.AdminDecisionCandidatureRequest;
import com.medivet.adoptanimal.dto.CandidatureResponse;
import com.medivet.adoptanimal.dto.SuiviCandidatureResponse;
import com.medivet.adoptanimal.service.CandidatureService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/candidatures")
public class AdminCandidatureController {
    private final CandidatureService candidatureService;
    private final byte[] internalToken;

    public AdminCandidatureController(CandidatureService candidatureService,
                                      @Value("${admin.internal-token}") String internalToken) {
        this.candidatureService = candidatureService;
        this.internalToken = internalToken.getBytes(StandardCharsets.UTF_8);
    }

    @GetMapping
    public List<SuiviCandidatureResponse> listAll(
            @RequestHeader(value = "X-Admin-Internal-Token", required = false) String token) {
        requireInternalToken(token);
        return candidatureService.listerPourAdmin();
    }

    @PatchMapping("/{id}/decision")
    public CandidatureResponse decide(@PathVariable Long id,
                                      @RequestHeader(value = "X-Admin-Internal-Token", required = false) String token,
                                      @Valid @RequestBody AdminDecisionCandidatureRequest request) {
        requireInternalToken(token);
        return CandidatureResponse.from(candidatureService.deciderParAdmin(
                id, request.statut(), request.commentaire(), request.actorId()));
    }

    private void requireInternalToken(String token) {
        if (token == null || !MessageDigest.isEqual(internalToken, token.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Jeton administrateur interne invalide");
        }
    }
}
