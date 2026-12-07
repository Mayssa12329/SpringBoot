package com.medivet.notification.security;

import org.springframework.http.HttpHeaders;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
public class CurrentUserService {
    private final RestClient authRestClient;

    public CurrentUserService(RestClient authRestClient) {
        this.authRestClient = authRestClient;
    }

    public Long userId(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Jeton utilisateur requis");
        }
        try {
            AuthUser user = authRestClient.get()
                    .uri("/api/utilisateurs/moi")
                    .header(HttpHeaders.AUTHORIZATION, authorization)
                    .retrieve()
                    .body(AuthUser.class);
            if (user == null || user.id() == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur introuvable");
            }
            return user.id();
        } catch (ResponseStatusException exception) {
            throw exception;
        } catch (HttpClientErrorException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Jeton utilisateur invalide");
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Le service utilisateur est indisponible");
        }
    }

    private record AuthUser(Long id) {}
}
