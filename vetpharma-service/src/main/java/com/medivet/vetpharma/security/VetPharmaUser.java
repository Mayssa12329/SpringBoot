package com.medivet.vetpharma.security;

public record VetPharmaUser(Long id, String email, String role) {
    public boolean isPharmacie() {
        return "PHARMACIE".equalsIgnoreCase(role);
    }

    public boolean isAdmin() {
        return "ADMINISTRATEUR".equalsIgnoreCase(role) || "ADMIN".equalsIgnoreCase(role);
    }
}
