package com.medivet.vetpharma.dto;

import com.medivet.vetpharma.entity.Pharmacie;

import java.util.Base64;

public record PharmacieDto(
        Long   pharmacieId,
        String nom,
        String adresse,
        String ville,
        String telephone,
        Long   ownerId,
        String imageUrl
) {
    public static PharmacieDto from(Pharmacie p) {
        return new PharmacieDto(p.getPharmacieId(), p.getNom(), p.getAdresse(),
                                p.getVille(), p.getTelephone(), p.getOwnerId(),
                                toImageDataUrl(p));
    }

    /** Convertit l'image stockée en base (bytea) en URL « data: » exploitable par le frontend. */
    private static String toImageDataUrl(Pharmacie p) {
        byte[] data = p.getImageData();
        if (data == null || data.length == 0 || p.getImageContentType() == null) {
            return null;
        }
        return "data:" + p.getImageContentType() + ";base64," + Base64.getEncoder().encodeToString(data);
    }
}
