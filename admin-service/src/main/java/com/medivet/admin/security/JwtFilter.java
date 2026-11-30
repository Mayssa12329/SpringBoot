package com.medivet.admin.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Qualifier;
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

    public JwtFilter(@Value("${jwt.secret}") String secret,
                     @Qualifier("authServiceClient") RestClient authClient) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes());
        this.authClient = authClient;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String authorization = request.getHeader("Authorization");
        if (authorization != null && authorization.startsWith("Bearer ")) {
            try {
                String email = Jwts.parser().verifyWith(key).build()
                        .parseSignedClaims(authorization.substring(7)).getPayload().getSubject();
                UserIdentity user = authClient.get()
                        .uri("/api/utilisateurs/moi")
                        .header("Authorization", authorization)
                        .retrieve()
                        .body(UserIdentity.class);
                if (email != null && user != null && user.id() != null && user.role() != null) {
                    AdminIdentity identity = new AdminIdentity(user.id(), email, user.role());
                    var authentication = new UsernamePasswordAuthenticationToken(identity, null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + user.role())));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            } catch (RuntimeException ignored) {
                SecurityContextHolder.clearContext();
            }
        }
        filterChain.doFilter(request, response);
    }

    private record UserIdentity(Long id, String role) {
    }
}
