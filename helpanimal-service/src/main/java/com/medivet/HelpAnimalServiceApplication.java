package com.medivet;

import com.medivet.helpanimal.security.JwtUtil;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.web.client.RestClientCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpHeaders;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@SpringBootApplication
@EnableScheduling
@EnableAsync
public class HelpAnimalServiceApplication {

    public static void main(String[] args) {
        SpringApplication.run(HelpAnimalServiceApplication.class, args);
    }

    @Bean
    public RestTemplate restTemplate(JwtUtil jwtUtil) {
        RestTemplate template = new RestTemplate();
        template.getInterceptors().add((request, body, execution) -> {
            ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            if (attrs != null && attrs.getRequest() != null) {
                String authHeader = attrs.getRequest().getHeader("Authorization");
                if (authHeader != null && !authHeader.isEmpty()) {
                    request.getHeaders().set("Authorization", authHeader);
                    return execution.execute(request, body);
                }
            }
            // Fallback token systeme pour les appels en arriere-plan
            String sysToken = jwtUtil.genererToken("system-helpanimal@medivet.com");
            request.getHeaders().set("Authorization", "Bearer " + sysToken);
            return execution.execute(request, body);
        });
        return template;
    }

    /**
     * Meme strategie d'authentification que le {@link RestTemplate} ci-dessus, appliquee au
     * RestClient (appels sortants HelpAnimal -> PetPass). Les appels inter-services partent avec
     * le jeton de la requete courante, ou un jeton systeme en arriere-plan (RM13/RM16). Un en-tete
     * Authorization deja positionne explicitement (ex. jeton propage a travers un evenement
     * asynchrone) n'est jamais ecrase.
     */
    @Bean
    public RestClientCustomizer restClientAuthCustomizer(JwtUtil jwtUtil) {
        return builder -> builder.requestInterceptor((request, body, execution) -> {
            if (request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION) != null) {
                return execution.execute(request, body);
            }
            ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            if (attrs != null && attrs.getRequest() != null) {
                String authHeader = attrs.getRequest().getHeader("Authorization");
                if (authHeader != null && !authHeader.isEmpty()) {
                    request.getHeaders().set("Authorization", authHeader);
                    return execution.execute(request, body);
                }
            }
            String sysToken = jwtUtil.genererToken("system-helpanimal@medivet.com");
            request.getHeaders().set("Authorization", "Bearer " + sysToken);
            return execution.execute(request, body);
        });
    }
}
