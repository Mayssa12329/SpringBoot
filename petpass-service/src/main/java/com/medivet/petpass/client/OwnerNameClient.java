package com.medivet.petpass.client;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Résout le nom complet d'un ou plusieurs propriétaires (ownerId) auprès de l'auth-service.
 * Les noms vivent dans auth_db (Database per Service) : PetPass ne les stocke pas,
 * il les récupère via GET /api/utilisateurs/profils?ids=... en relayant le JWT de l'appelant.
 */
@Component
public class OwnerNameClient {

    private static final Logger log = LoggerFactory.getLogger(OwnerNameClient.class);

    private final RestTemplate restTemplate;

    @Value("${auth.service.url:http://localhost:8081}")
    private String authServiceUrl;

    /** Cache mémoire simple : id utilisateur -> nom complet (évite les appels répétés). */
    private final Map<Long, String> cache = new ConcurrentHashMap<>();

    public OwnerNameClient(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    /**
     * Résout en masse les noms des propriétaires demandés.
     * Un seul appel HTTP pour tous les identifiants non encore en cache.
     * Toute erreur est silencieuse : l'appelant se rabat sur un nom vide.
     */
    public Map<Long, String> resolveAll(Collection<Long> ownerIds) {
        Map<Long, String> result = new HashMap<>();
        if (ownerIds == null || ownerIds.isEmpty()) {
            return result;
        }

        List<Long> missing = new ArrayList<>();
        for (Long id : new LinkedHashSet<>(ownerIds)) {
            if (id == null) {
                continue;
            }
            String cached = cache.get(id);
            if (cached != null) {
                result.put(id, cached);
            } else {
                missing.add(id);
            }
        }

        if (missing.isEmpty()) {
            return result;
        }

        try {
            String ids = missing.stream().map(String::valueOf).reduce((a, b) -> a + "," + b).orElse("");
            String url = UriComponentsBuilder.fromUriString(authServiceUrl + "/api/utilisateurs/profils")
                    .queryParam("ids", ids)
                    .toUriString();

            HttpHeaders headers = new HttpHeaders();
            String authorization = currentAuthorizationHeader();
            if (authorization != null) {
                headers.set("Authorization", authorization);
            }

            ResponseEntity<List<Map<String, Object>>> response = restTemplate.exchange(
                    url,
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    new ParameterizedTypeReference<List<Map<String, Object>>>() {}
            );

            List<Map<String, Object>> profils = response.getBody();
            if (profils != null) {
                for (Map<String, Object> profil : profils) {
                    Object rawId = profil.get("id");
                    Object nomComplet = profil.get("nomComplet");
                    if (rawId != null && nomComplet != null) {
                        Long id = Long.valueOf(String.valueOf(rawId));
                        String nom = String.valueOf(nomComplet);
                        cache.put(id, nom);
                        result.put(id, nom);
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Résolution des noms de propriétaires indisponible : {}", e.toString());
        }

        return result;
    }

    /** Récupère le JWT de la requête entrante pour l'envoyer à l'auth-service. */
    private String currentAuthorizationHeader() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            HttpServletRequest request = attrs.getRequest();
            return request.getHeader("Authorization");
        }
        return null;
    }
}
