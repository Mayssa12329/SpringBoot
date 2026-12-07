package com.medivet.vetpharma.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "pharmacie")
public class Pharmacie {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long pharmacieId;

    @Column(nullable = false, length = 150)
    private String nom;

    @Column(nullable = false, length = 255)
    private String adresse;

    @Column(nullable = false, length = 100)
    private String ville;

    @Column(length = 20)
    private String telephone;

    @Column(name = "owner_id")
    private Long ownerId;

    @Column(name = "image_data", columnDefinition = "bytea")
    private byte[] imageData;

    @Column(name = "image_content_type", length = 100)
    private String imageContentType;

    protected Pharmacie() {}

    public Pharmacie(String nom, String adresse, String ville, String telephone) {
        this(nom, adresse, ville, telephone, null);
    }

    public Pharmacie(String nom, String adresse, String ville, String telephone, Long ownerId) {
        this.nom       = nom;
        this.adresse   = adresse;
        this.ville     = ville;
        this.telephone = telephone;
        this.ownerId   = ownerId;
    }

    public Long   getPharmacieId() { return pharmacieId; }
    public String getNom()         { return nom; }
    public String getAdresse()     { return adresse; }
    public String getVille()       { return ville; }
    public String getTelephone()   { return telephone; }
    public Long   getOwnerId()     { return ownerId; }
    public byte[] getImageData()   { return imageData; }
    public String getImageContentType() { return imageContentType; }

    public void setOwnerId(Long ownerId) {
        this.ownerId = ownerId;
    }

    /** Remplace l'image de la pharmacie (bytea PostgreSQL). */
    public void setImage(byte[] imageData, String imageContentType) {
        this.imageData = imageData;
        this.imageContentType = imageContentType;
    }

    public void updateDetails(String nom, String adresse, String ville, String telephone) {
        if (nom != null && !nom.isBlank()) this.nom = nom.trim();
        if (adresse != null) this.adresse = adresse.trim();
        if (ville != null && !ville.isBlank()) this.ville = ville.trim();
        if (telephone != null) this.telephone = telephone.trim();
    }
}
