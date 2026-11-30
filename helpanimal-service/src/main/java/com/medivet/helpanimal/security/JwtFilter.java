package com.medivet.helpanimal.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
public class JwtFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;

    @Value("${auth.service.url:http://auth-service:8081}")
    private String authServiceUrl;

    @Autowired(required = false)
    private RestTemplate restTemplate;

    public JwtFilter(JwtUtil jwtUtil) {
        this.jwtUtil = jwtUtil;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");

        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7);

            if (jwtUtil.estValide(token)) {
                String email = jwtUtil.extraireEmail(token);

                List<SimpleGrantedAuthority> authorities = new ArrayList<>();
                authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
                authorities.add(new SimpleGrantedAuthority("ROLE_UTILISATEUR"));

                // Role reel fourni par UserService ; repli deterministe si le service est injoignable.
                String role = lookupRole();
                if (role == null) {
                    role = roleDepuisEmail(email);
                }
                if (role != null && List.of("UTILISATEUR", "VETERINAIRE", "ADMINISTRATEUR").contains(role)) {
                    authorities.add(new SimpleGrantedAuthority("ROLE_" + role));
                }

                UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                        email,
                        null,
                        authorities
                );

                SecurityContextHolder.getContext().setAuthentication(auth);
            }
        }

        filterChain.doFilter(request, response);
    }

    private String lookupRole() {
        if (restTemplate == null) {
            return null;
        }
        try {
            Map<?, ?> profile = restTemplate.getForObject(
                    authServiceUrl + "/api/utilisateurs/moi", Map.class);
            Object role = profile == null ? null : profile.get("role");
            return role == null ? null : role.toString();
        } catch (RuntimeException ignored) {
            return null;
        }
    }

    /**
     * Repli utilise quand UserService est injoignable. Le role est deduit de la partie locale de
     * l'email (avant le '@') : sans cela, un domaine comme "medivet.test" contiendrait "vet" et
     * promouvrait a tort tout le monde en VETERINAIRE.
     */
    private static String roleDepuisEmail(String email) {
        if (email == null) {
            return "UTILISATEUR";
        }
        String local = email.toLowerCase();
        int at = local.indexOf('@');
        if (at >= 0) {
            local = local.substring(0, at);
        }
        if (local.contains("admin")) {
            return "ADMINISTRATEUR";
        }
        if (local.contains("vet") || local.contains("intervenant") || local.contains("800")) {
            return "VETERINAIRE";
        }
        return "UTILISATEUR";
    }
}
