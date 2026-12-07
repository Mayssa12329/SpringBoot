package com.medivet.petpass.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;

@Component
public class JwtUtil {

    @Value("${jwt.secret:MedivetSecretKey2024SuperLongueClePourLaSecuriteJWT!}")
    private String secret;

    private SecretKey getCle() {
        return Keys.hmacShaKeyFor(secret.getBytes());
    }

    public String extraireEmail(String token) {
        return extraireClaims(token).getSubject();
    }

    /**
     * Extrait l'identifiant du compte propriétaire depuis le claim "userId" (ajouté par l'Auth Service).
     * @return l'id du compte, ou null si le token ne le porte pas (ancien token ou jeton système).
     */
    public Long extraireUserId(String token) {
        Object value = extraireClaims(token).get("userId");
        if (value instanceof Number number) {
            return number.longValue();
        }
        return null;
    }

    /**
     * Extrait le rôle métier depuis le claim "role".
     * @return le rôle (UTILISATEUR, VETERINAIRE, PHARMACIE, ADMINISTRATEUR), ou null si absent.
     */
    public String extraireRole(String token) {
        Object value = extraireClaims(token).get("role");
        return value != null ? value.toString() : null;
    }

    public boolean estValide(String token) {
        try {
            extraireClaims(token);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private Claims extraireClaims(String token) {
        return Jwts.parser()
                .verifyWith(getCle())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
