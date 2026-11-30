package com.medivet.adoptanimal.controller;

import com.medivet.adoptanimal.dto.AnnonceResponse;
import com.medivet.adoptanimal.dto.MasquerAnnonceRequest;
import com.medivet.adoptanimal.service.AnnonceService;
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
@RequestMapping("/api/v1/admin/annonces")
public class AdminAnnonceController {
    private final AnnonceService annonceService;
    private final byte[] internalToken;

    public AdminAnnonceController(AnnonceService annonceService,
                                  @Value("${admin.internal-token}") String internalToken) {
        this.annonceService = annonceService;
        this.internalToken = internalToken.getBytes(StandardCharsets.UTF_8);
    }

    @GetMapping
    public List<AnnonceResponse> listAll(
            @RequestHeader(value = "X-Admin-Internal-Token", required = false) String token) {
        requireInternalToken(token);
        return annonceService.listerToutes().stream().map(AnnonceResponse::from).toList();
    }

    @PatchMapping("/{id}/hide")
    public AnnonceResponse hide(@PathVariable Long id,
                                @RequestHeader(value = "X-Admin-Internal-Token", required = false) String token,
                                @Valid @RequestBody MasquerAnnonceRequest request) {
        requireInternalToken(token);
        return AnnonceResponse.from(annonceService.masquer(id, request.actorId(), request.reason()));
    }

    private void requireInternalToken(String token) {
        if (token == null || !MessageDigest.isEqual(internalToken, token.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Jeton administrateur interne invalide");
        }
    }
}
