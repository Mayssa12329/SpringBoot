package com.medivet.admin.config;

import java.net.http.HttpClient;
import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class RestClientConfig {
    @Bean("authServiceClient")
    RestClient authServiceClient(@Value("${services.auth.url}") String url) {
        return client(url);
    }

    @Bean("helpAnimalClient")
    RestClient helpAnimalClient(@Value("${services.helpanimal.url}") String url) {
        return client(url);
    }

    @Bean("adoptionClient")
    RestClient adoptionClient(@Value("${services.adoption.url}") String url) {
        return client(url);
    }

    @Bean("rescueClient")
    RestClient rescueClient(@Value("${services.rescue.url}") String url) {
        return client(url);
    }

    @Bean("notificationClient")
    RestClient notificationClient(@Value("${services.notification.url}") String url) {
        return client(url);
    }

    private RestClient client(String url) {
        // JdkClientHttpRequestFactory (java.net.http.HttpClient) supporte PATCH, contrairement a
        // SimpleClientHttpRequestFactory (HttpURLConnection) qui leve "Invalid HTTP method: PATCH".
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(4))
                .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(12));
        return RestClient.builder().baseUrl(url).requestFactory(factory).build();
    }
}
