package com.medivet.vetpharma.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "produit")
public class Produit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long produitId;

    @Column(nullable = false, length = 150)
    private String nom;

    @Column(length = 500)
    private String description;

    @Column(nullable = false, length = 100)
    private String categorie;

    @Column(nullable = false, length = 30)
    private String unite;   // mg | ml | comprimé | dose …

    /** Prix unitaire en dinars tunisiens (DT) — optionnel (Flyway V2). */
    @Column(precision = 10, scale = 2)
    private BigDecimal prix;

    @Column(name = "image_data", columnDefinition = "bytea")
    private byte[] imageData;

    @Column(name = "image_content_type", length = 100)
    private String imageContentType;

    protected Produit() {}

    public Produit(String nom, String description, String categorie, String unite) {
        this(nom, description, categorie, unite, null);
    }

    public Produit(String nom, String description, String categorie, String unite, BigDecimal prix) {
        this.nom         = nom;
        this.description = description;
        this.categorie   = categorie;
        this.unite       = unite;
        this.prix        = prix;
    }

    // ── Mutation US33 ─────────────────────────────────────────────────────

    /** Met à jour tous les champs modifiables du produit (US33 – ModifierProduit). */
    public void mettreAJour(String nom, String description, String categorie, String unite, BigDecimal prix) {
        this.nom         = nom;
        this.description = description;
        this.categorie   = categorie;
        this.unite       = unite;
        this.prix        = prix;
    }

    // ── Accesseurs ────────────────────────────────────────────────────────
    public Long       getProduitId()   { return produitId; }
    public String     getNom()         { return nom; }
    public String     getDescription() { return description; }
    public String     getCategorie()   { return categorie; }
    public String     getUnite()       { return unite; }
    public BigDecimal getPrix()        { return prix; }
    public void       setPrix(BigDecimal prix) { this.prix = prix; }
    public byte[]     getImageData() { return imageData; }
    public String     getImageContentType() { return imageContentType; }
    public void       setImage(byte[] imageData, String imageContentType) {
        this.imageData = imageData;
        this.imageContentType = imageContentType;
    }
}
