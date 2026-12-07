package com.medivet.vetpharma.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.filter.OncePerRequestFilter;

import javax.crypto.SecretKey;
import java.io.IOException;
import java.util.List;

@Component
public class JwtFilter extends OncePerRequestFilter {

    private final SecretKey key;
    private final RestClient authClient;

    public JwtFilter(
            @Value("${jwt.secret:MedivetSecretKey2024SuperLongueClePourLaSecuriteJWT!}") String secret,
            @Value("${auth.service.url:http://auth-service:8081}") String authServiceUrl) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes());
        this.authClient = RestClient.builder().baseUrl(authServiceUrl).build();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            try {
                Claims claims = Jwts.parser().verifyWith(key).build()
                        .parseSignedClaims(authHeader.substring(7))
                        .getPayload();
                String email = claims.getSubject();
                String role = claims.get("role", String.class);
                Number userIdClaim = claims.get("userId", Number.class);
                Long userId = userIdClaim != null ? userIdClaim.longValue() : null;

                if ((userId == null || role == null || role.isBlank()) && email != null) {
                    UserIdentity identity = lookupUser(authHeader);
                    if (identity != null) {
                        if (userId == null) userId = identity.id();
                        if (role == null || role.isBlank()) role = identity.role();
                    }
                }

                if (email != null && role != null && !role.isBlank()) {
                    String normalizedRole = role.trim().toUpperCase();
                    VetPharmaUser principal = new VetPharmaUser(userId, email, normalizedRole);
                    var auth = new UsernamePasswordAuthenticationToken(
                            principal,
                            null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + normalizedRole))
                    );
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            } catch (RuntimeException ignored) {
                SecurityContextHolder.clearContext();
            }
        }
        filterChain.doFilter(request, response);
    }

    private UserIdentity lookupUser(String authHeader) {
        try {
            return authClient.get()
                    .uri("/api/utilisateurs/moi")
                    .header("Authorization", authHeader)
                    .retrieve()
                    .body(UserIdentity.class);
        } catch (RuntimeException ignored) {
            return null;
        }
    }

    private record UserIdentity(Long id, String role) {
    }
}
