# 🩺 COMPTES VÉTÉRINAIRES - MEDIVET CONNECT

## 📋 COMPTES VÉTÉRINAIRES DISPONIBLES

### ✅ **COMPTE 1 - Vétérinaire de Test Principal**

```
📧 Email    : vet.test@medivet.fr
🔑 Password : password123
👤 Nom      : Test Vet
🏥 Rôle     : VETERINAIRE
```

**Accès après connexion :** Page `/dashboard` (tableau de bord vétérinaire)

---

### ✅ **COMPTE 2 - Vétérinaire Sophie Martin**

```
📧 Email    : vet2@medivet.fr
🔑 Password : password123
👤 Nom      : Sophie Martin
🏥 Rôle     : VETERINAIRE
```

**Accès après connexion :** Page `/dashboard` avec rendez-vous et missions

---

### 📊 **COMPTES VÉTÉRINAIRES SUPPLÉMENTAIRES**

| Email | Nom | Prénom | Mot de passe | Statut |
|-------|-----|--------|--------------|--------|
| vet.152620@medivet.test | Martin | Bob | password123 | ✅ Actif |
| vet.152915@medivet.test | Martin | Bob | password123 | ✅ Actif |
| vet.153539@medivet.test | Martin | Bob | password123 | ✅ Actif |
| vet.153959@medivet.test | Martin | Bob | password123 | ✅ Actif |

---

## 🔐 RECOMMANDATION

**Utilisez le compte principal pour les tests :**

```json
{
  "email": "vet.test@medivet.fr",
  "motDePasse": "password123"
}
```

---

## 🎯 FONCTIONNALITÉS ACCESSIBLES (Rôle VETERINAIRE)

✅ **Tableau de bord vétérinaire** (`/dashboard`)
- Consulter ses rendez-vous
- Gérer ses disponibilités
- Voir les missions de sauvetage

✅ **Missions HelpAnimal/RescueCoordination**
- Accepter des missions de sauvetage
- Suivre les interventions en temps réel
- Mettre à jour le statut des missions

✅ **Dossiers médicaux PetPass**
- Consulter les carnets de santé (avec autorisation)
- Ajouter des comptes rendus médicaux
- Enregistrer les vaccinations et traitements

✅ **Rendez-vous VetBooking**
- Gérer son agenda
- Confirmer/annuler des rendez-vous
- Voir la liste d'attente

❌ **Accès interdits** (redirection automatique)
- Page `/pets` (réservée aux propriétaires)
- Fonctionnalités d'adoption (réservées aux propriétaires)

---

## 📱 TEST DE CONNEXION

### Via l'interface web (http://localhost:4200)

1. Ouvrir http://localhost:4200
2. Cliquer sur "Connexion"
3. Entrer :
   - Email : `vet.test@medivet.fr`
   - Mot de passe : `password123`
4. Cliquer "Se connecter"
5. ✅ Redirection automatique vers `/dashboard`

### Via API REST

```bash
# Connexion
curl -X POST http://localhost:8080/api/v1/auth/connexion \
  -H "Content-Type: application/json" \
  -d '{
    "email": "vet.test@medivet.fr",
    "motDePasse": "password123"
  }'

# Réponse attendue:
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "utilisateur": {
    "id": 2,
    "email": "vet.test@medivet.fr",
    "nom": "Test",
    "prenom": "Vet",
    "role": "VETERINAIRE"
  }
}
```

---

## 🆚 COMPARAISON AVEC COMPTE PROPRIÉTAIRE

| Fonctionnalité | Propriétaire | Vétérinaire |
|----------------|--------------|-------------|
| Page d'accueil après login | `/pets` | `/dashboard` |
| Créer signalement HelpAnimal | ✅ | ✅ |
| Accepter missions sauvetage | ❌ | ✅ |
| Gérer ses animaux PetPass | ✅ | ❌ |
| Consulter dossiers médicaux | Ses animaux uniquement | Avec autorisation |
| Prendre rendez-vous | ✅ | ❌ |
| Gérer disponibilités RDV | ❌ | ✅ |
| Adopter un animal | ✅ | ❌ |

---

## 🔧 SI BESOIN DE CRÉER UN NOUVEAU VÉTÉRINAIRE

**Via l'API d'inscription :**

```bash
curl -X POST http://localhost:8080/api/v1/auth/inscription \
  -H "Content-Type: application/json" \
  -d '{
    "email": "nouveau.vet@medivet.fr",
    "motDePasse": "VetSecure2024!",
    "nom": "Nouveau",
    "prenom": "Veterinaire",
    "role": "VETERINAIRE",
    "telephone": "0612345678",
    "adresse": "123 rue de la Clinique, Paris"
  }'
```

**Via PostgreSQL directement :**

```sql
-- Se connecter à auth_db
docker exec -it medivet-auth-db psql -U auth_user -d auth_db

-- Insérer un vétérinaire
-- Note: Le mot de passe doit être haché avec BCrypt
-- password123 haché = $2a$10$...

INSERT INTO utilisateurs (email, mot_de_passe, nom, prenom, role, telephone, adresse)
VALUES (
  'nouveau.vet@clinique.fr',
  '$2a$10$8jgj0fiiw6ok/VmolCjDuewO9yQq9psY/k2JiPeJWkW4YbOKs1sS.',
  'Dupuis',
  'Marie',
  'VETERINAIRE',
  '0698765432',
  '10 avenue des Soins, Lyon'
);
```

---

## ✅ RÉSUMÉ COMPTE RECOMMANDÉ

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   COMPTE VÉTÉRINAIRE DE TEST
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📧 vet.test@medivet.fr
🔑 password123

Accès dashboard vétérinaire
Missions de sauvetage activées
Consultation dossiers médicaux
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

**Utilisez ce compte pour tester les scénarios vétérinaires !** 🩺
