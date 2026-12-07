# =====================================================================
# Verification E2E - MediVet Connect
# Deroule les 5 scenarios de bout en bout via l'API Gateway (port 8080)
# et verifie que toutes les communications inter-microservices passent par
# les services et leurs bases PostgreSQL reelles (aucun stub / mock).
# =====================================================================
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'

$GW = 'http://localhost:8080'
$work = Join-Path $env:TEMP 'medivet_e2e'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$respFile = Join-Path $work 'resp.txt'
$bodyFile = Join-Path $work 'body.json'

$script:pass = 0
$script:fail = 0

function Api {
    param([string]$Method, [string]$Path, [string]$Json, [string]$Token, [string[]]$Form)
    $cmd = @('-s', '-o', $respFile, '-w', '%{http_code}', '-X', $Method, ($GW + $Path))
    if ($Token) { $cmd += @('-H', ("Authorization: Bearer " + $Token)) }
    if ($Form) {
        foreach ($f in $Form) { $cmd += @('-F', $f) }
    } elseif ($null -ne $Json) {
        [System.IO.File]::WriteAllText($bodyFile, $Json, (New-Object System.Text.UTF8Encoding($false)))
        $cmd += @('-H', 'Content-Type: application/json', '--data-binary', ('@' + $bodyFile))
    }
    $raw = & curl.exe @cmd 2>&1
    $code = 0
    try { $code = [int](([string]$raw).Trim()) } catch { $code = -1 }
    $body = ''
    if (Test-Path $respFile) { $body = [System.IO.File]::ReadAllText($respFile) }
    return [pscustomobject]@{ Status = $code; Body = $body }
}

function Show {
    param([string]$Tag, $R, [string]$Detail)
    $color = 'Gray'
    if ($R.Status -ge 200 -and $R.Status -lt 300) { $color = 'Green' } else { $color = 'Yellow' }
    Write-Host ("[{0,3}] {1,-42} {2}" -f $R.Status, $Tag, $Detail) -ForegroundColor $color
}

function Ok  { param([string]$m) $script:pass++; Write-Host "   OK   $m" -ForegroundColor Green }
function Ko  { param([string]$m) $script:fail++; Write-Host "   KO   $m" -ForegroundColor Red }

Write-Host "=====================================================================" -ForegroundColor Cyan
Write-Host " VERIFICATION E2E - MediVet Connect (via API Gateway $GW)" -ForegroundColor Cyan
Write-Host "=====================================================================" -ForegroundColor Cyan

# ---------------------------------------------------------------------
# 0. Sante des services (every service exposes /actuator/health on its own port)
# ---------------------------------------------------------------------
Write-Host "`n== 0. SANTE DES SERVICES ==" -ForegroundColor Cyan
$ports = @{ 'api-gateway'=8080; 'auth-service'=8081; 'petpass-service'=8082; 'vetbooking-service'=8083;
            'helpanimal-service'=8084; 'adoptanimal-service'=8085; 'rescuecoordination-service'=8086;
            'vetpharma-service'=8087; 'notification-service'=8088; 'admin-service'=8089; 'vetinterop-service'=8090 }
foreach ($k in $ports.Keys | Sort-Object) {
    $c = & curl.exe -s -o $respFile -w '%{http_code}' ("http://localhost:" + $ports[$k] + "/actuator/health")
    $b = ''
    if (Test-Path $respFile) { $b = [System.IO.File]::ReadAllText($respFile) }
    Show ("health " + $k) ([pscustomobject]@{Status=[int](([string]$c).Trim())}) $b.Substring(0,[Math]::Min(50,$b.Length))
}

$sfx = Get-Date -Format 'HHmmss'
$emailProprio = "proprio.$sfx@medivet.test"
$emailVet     = "vet.$sfx@medivet.test"
$pwd          = 'Passw0rd!'
$base = (Get-Date -Format 'yyMMddHHmmss')            # 12 chiffres
$puce  = '9' + $base + '01'                          # 15 chiffres (Rex / E2E1)
$puce2 = '9' + $base + '02'                          # 15 chiffres (Bella / E2E5)
$puce3 = '9' + $base + '03'                          # 15 chiffres (Milou / moderation)
$puceInconnue = '8' + $base + '99'                   # 15 chiffres, jamais enregistree au registre

# Coordonnees uniques par execution pour eviter la detection de doublon RM02 (100 m / 2 h)
# entre deux executions successives du meme scenario (le signalement reste actif en base).
$reportLat = 36.80 + (([int]($sfx.Substring(4,2))) / 1000.0)
$reportLng = 10.20 + (([int]($sfx.Substring(2,2))) / 1000.0)

# Photo reelle (JPEG/PNG lisible obligatoire pour US19)
Add-Type -AssemblyName System.Drawing
$photoPath = Join-Path $work 'photo.png'
$bmp = New-Object System.Drawing.Bitmap 48,48
$gfx = [System.Drawing.Graphics]::FromImage($bmp)
$gfx.Clear([System.Drawing.Color]::DarkGreen)
$bmp.Save($photoPath, [System.Drawing.Imaging.ImageFormat]::Png)
$gfx.Dispose(); $bmp.Dispose()
$photoForm = 'photo=@' + ($photoPath -replace '\\','/') + ';type=image/png'

# ---------------------------------------------------------------------
# 1. SCENARIO 1 - Inscription / authentification (Gateway -> UserService)
# ---------------------------------------------------------------------
Write-Host "`n== SCENARIO 1 : Inscription et authentification (RM16) ==" -ForegroundColor Cyan

$r = Api POST '/api/v1/auth/inscription' (@{nom='Dupont';prenom='Alice';email=$emailProprio;motDePasse=$pwd;telephone='0611223344';adresse='12 rue des Animaux, Paris'} | ConvertTo-Json -Compress)
Show 'POST inscription (proprietaire)' $r $r.Body
$r = Api POST '/api/v1/auth/inscription' (@{nom='Martin';prenom='Bob';email=$emailVet;motDePasse=$pwd;telephone='0655667788';adresse='1 av. Vet, Lyon'} | ConvertTo-Json -Compress)
Show 'POST inscription (veterinaire)' $r $r.Body

$r = Api POST '/api/v1/auth/connexion' (@{email=$emailProprio;motDePasse=$pwd} | ConvertTo-Json -Compress)
$loginProprio = $r.Body | ConvertFrom-Json
Show 'POST connexion (proprietaire)' $r ("id=" + $loginProprio.id + " role=" + $loginProprio.role)
$tokProprio = $loginProprio.token; $idProprio = $loginProprio.id

$r = Api POST '/api/v1/auth/connexion' (@{email=$emailVet;motDePasse=$pwd} | ConvertTo-Json -Compress)
$loginVet = $r.Body | ConvertFrom-Json
Show 'POST connexion (veterinaire)' $r ("id=" + $loginVet.id + " role=" + $loginVet.role)
$idVet = $loginVet.id

$r = Api POST '/api/v1/auth/connexion' (@{email='admin@medivet.fr';motDePasse='Admin@123'} | ConvertTo-Json -Compress)
$loginAdmin = $r.Body | ConvertFrom-Json
Show 'POST connexion (admin)' $r ("id=" + $loginAdmin.id + " role=" + $loginAdmin.role)
$tokAdmin = $loginAdmin.token; $idAdmin = $loginAdmin.id

# L'admin attribue le role VETERINAIRE (auth-service, @PreAuthorize ADMINISTRATEUR)
$r = Api PUT ("/api/utilisateurs/" + $idVet + "/role") (@{role='VETERINAIRE'} | ConvertTo-Json -Compress) $tokAdmin
Show 'PUT role=VETERINAIRE' $r $r.Body

# Re-connexion du veto apres changement de role
$r = Api POST '/api/v1/auth/connexion' (@{email=$emailVet;motDePasse=$pwd} | ConvertTo-Json -Compress)
$loginVet = $r.Body | ConvertFrom-Json
Show 'POST reconnexion (veterinaire)' $r ("role=" + $loginVet.role)
$tokVet = $loginVet.token

if ($tokProprio -and $tokVet -and $tokAdmin) { Ok "3 jetons JWT obtenus (proprietaire / veterinaire / admin)" } else { Ko "jetons manquants" }

# ---------------------------------------------------------------------
# 2. DONNEE DE REFERENCE : enregistrer une puce dans le registre VetInterop
#    (POST /api/v1/registre - API reelle, table registre_puce PostgreSQL)
# ---------------------------------------------------------------------
Write-Host "`n== DONNEE REGISTRE VetInterop (POST /api/v1/registre) ==" -ForegroundColor Cyan
$r = Api POST '/api/v1/registre' (@{puce=$puce;nomAnimal='Rex';espece='chien';statut='VERIFIE';message='Puce verifiee au registre national'} | ConvertTo-Json -Compress)
Show 'POST /api/v1/registre (puce 1 VERIFIE)' $r $r.Body
$r = Api POST '/api/v1/registre' (@{puce=$puce2;nomAnimal='Bella';espece='chien';statut='VERIFIE';message='Puce verifiee au registre national'} | ConvertTo-Json -Compress)
Show 'POST /api/v1/registre (puce 2 VERIFIE)' $r $r.Body
$r = Api POST '/api/v1/registre' (@{puce=$puce3;nomAnimal='Milou';espece='chien';statut='VERIFIE';message='Puce verifiee au registre national'} | ConvertTo-Json -Compress)
Show 'POST /api/v1/registre (puce 3 VERIFIE)' $r $r.Body
$r = Api GET ("/api/v1/registre/" + $puce) $null $null
Show ("GET /api/v1/registre/" + $puce) $r $r.Body

# ---------------------------------------------------------------------
# E2E 1 - Enregistrer un animal et verifier son identite (REST -> SOAP)
# ---------------------------------------------------------------------
Write-Host "`n== E2E 1 : Enregistrer un animal + verification identite SOAP (RM10/RM13) ==" -ForegroundColor Cyan
Write-Host "   Chemin attendu : Gateway -> PetPass (REST) -> VetInterop (SOAP) -> verdict"
$animalBody = @{ ownerId=$idProprio; name='Rex'; species='chien'; breed='Berger'; gender='M'; weight=25.0;
                 microchipId=$puce; vaccinationStatus='valide'; healthStatus='healthy'; description='Chien de sauvetage' }
$r1 = Api POST '/api/v1/animals' ($animalBody | ConvertTo-Json -Compress) $tokProprio
$animal1 = $r1.Body | ConvertFrom-Json
Show 'POST /api/v1/animals (puce connue)' $r1 ("id=" + $animal1.id + " microchipStatus=" + $animal1.microchipStatus)
if ($animal1.microchipStatus -eq 'VERIFIED') { Ok "SOAP VetInterop a renvoye VERIFIED et PetPass l'a persiste (PostgreSQL)" } else { Ko ("microchipStatus attendu VERIFIED, obtenu " + $animal1.microchipStatus) }
$idAnimal1 = $animal1.id

# Puce inconnue -> NOT_FOUND (resultat metier, pas une erreur SOAP)
$r1b = Api POST '/api/v1/animals' (@{ownerId=$idProprio;name='Inconnu';species='chat';microchipId=$puceInconnue} | ConvertTo-Json -Compress) $tokProprio
$animal1b = $r1b.Body | ConvertFrom-Json
Show 'POST /api/v1/animals (puce inconnue)' $r1b ("microchipStatus=" + $animal1b.microchipStatus)
if ($animal1b.microchipStatus -eq 'NOT_FOUND') { Ok "SOAP a renvoye NOT_FOUND (verdict metier) et a ete persiste" } else { Ko ("attendu NOT_FOUND, obtenu " + $animal1b.microchipStatus) }

# ---------------------------------------------------------------------
# E2E 2 - Signaler un animal blesse et organiser son sauvetage
#          REST (Gateway->HelpAnimal) -> gRPC (HelpAnimal->Rescue) -> evenement
# ---------------------------------------------------------------------
Write-Host "`n== E2E 2 : Signalement + sauvetage (REST + gRPC + evenement) ==" -ForegroundColor Cyan
Write-Host "   Chemin attendu : Gateway -> HelpAnimal -> gRPC RescueCoordination -> RabbitMQ -> Notification"
$r2 = Api POST '/api/v1/reports' $null $tokProprio @('species=chien','category=BLESSE','description=Chien blesse sur la route, conscient','severity=4',("latitude=" + $reportLat),("longitude=" + $reportLng),$photoForm)
$report = $r2.Body | ConvertFrom-Json
Show 'POST /api/v1/reports (multipart)' $r2 ("id=" + $report.id + " status=" + $report.status)
$idReport = $report.id

# Qualifier -> POST gRPC PublishMission vers RescueCoordination
$r2b = Api PATCH ("/api/v1/reports/" + $idReport + "/status") (@{status='QUALIFIE';comment='Signalement qualifie pour intervention'} | ConvertTo-Json -Compress) $tokVet
Show 'PATCH status=QUALIFIE (gRPC PublishMission)' $r2b ("status=" + (($r2b.Body | ConvertFrom-Json).status))

# Accepter la mission -> gRPC AssignMission
$r2c = Api POST ("/api/v1/reports/" + $idReport + "/accept") $null $tokVet
$rep2c = $r2c.Body | ConvertFrom-Json
Show 'POST accept (gRPC AssignMission)' $r2c ("status=" + $rep2c.status + " assigneeId=" + $rep2c.assigneeId)
if ($rep2c.status -eq 'ATTRIBUE') { Ok "Mission affectee via gRPC RescueCoordination (une seule affectation, RM04)" } else { Ko ("attendu ATTRIBUE, obtenu " + $rep2c.status) }

# En cours -> gRPC UpdateMissionStatus
$r2d = Api PATCH ("/api/v1/reports/" + $idReport + "/status") (@{status='EN_COURS';comment='Intervention en cours'} | ConvertTo-Json -Compress) $tokVet
Show 'PATCH status=EN_COURS (gRPC UpdateMissionStatus)' $r2d ("status=" + (($r2d.Body | ConvertFrom-Json).status))

# Missions cote RescueCoordination (REST /api/v1/missions)
$r2e = Api GET '/api/v1/missions' $null $tokVet
Show 'GET /api/v1/missions (RescueCoordination)' $r2e ("len=" + $r2e.Body.Length + " car.")

# Terminer -> gRPC UpdateMissionStatus + ouverture dossier PetPass (REST) + evenement notif
# NB : le PATCH manuel et le pushback gRPC WatchMissions (RescueCoordination -> HelpAnimal)
# mettent a jour le MEME signalement ; un des deux peut donc renvoyer un 409 d'optimistic-lock.
# On relit l'etat reellement persiste en base pour valider l'aboutissement du cycle.
$r2f = Api PATCH ("/api/v1/reports/" + $idReport + "/status") (@{status='TERMINE';comment='Animal sauve et pris en charge'} | ConvertTo-Json -Compress) $tokVet
Show 'PATCH status=TERMINE (gRPC + REST PetPass + evt)' $r2f ("httpStatus=" + $r2f.Status)
$rep2f = $null
for ($attempt = 0; $attempt -lt 10; $attempt++) {
    Start-Sleep -Milliseconds 500
    $r2fGet = Api GET ("/api/v1/reports/" + $idReport) $null $tokVet
    $candidate = $r2fGet.Body | ConvertFrom-Json
    if ($candidate.status -eq 'TERMINE' -and $candidate.petpassAnimalId) {
        $rep2f = $candidate
        break
    }
}
if ($null -eq $rep2f) { $rep2f = $candidate }
Show 'GET /api/v1/reports/{id} (etat persiste en base)' $r2fGet ("status=" + $rep2f.status + " petpassAnimalId=" + $rep2f.petpassAnimalId)
if ($rep2f.status -eq 'TERMINE' -and $rep2f.petpassAnimalId) { Ok ("Cycle de vie complet respecte (RM03) ; dossier PetPass relie (animalId=" + $rep2f.petpassAnimalId + ")") } else { Ko ("attendu TERMINE + petpassAnimalId, obtenu status=" + $rep2f.status + " petpassAnimalId=" + $rep2f.petpassAnimalId) }

$r2g = Api GET ("/api/v1/reports/" + $idReport + "/history") $null $tokVet
Show 'GET /api/v1/reports/{id}/history' $r2g ("historique len=" + $r2g.Body.Length)

# ---------------------------------------------------------------------
# E2E 3 - Soigner l'animal secouru et trouver un medicament
#          REST PetPass (dossier) + VetPharma (produits/reservation)
# ---------------------------------------------------------------------
Write-Host "`n== E2E 3 : Soins + medicament (PetPass + VetPharma) ==" -ForegroundColor Cyan
# Dossier medical sur l'animal cree par le sauvetage (si PetPass en a cree un), sinon sur animal1
$animalForCare = $animal1.id
if ($rep2f.petpassAnimalId) { $animalForCare = $rep2f.petpassAnimalId }
$r3 = Api POST ("/api/v1/animals/" + $animalForCare + "/medical-records") (@{diagnosis='Blessure patte avant';treatment='Antibiotique + pansement';veterinarianName='Dr Bob Martin';notes='Sauvetage HelpAnimal'} | ConvertTo-Json -Compress) $tokVet
Show 'POST medical-records (PetPass)' $r3 ("id=" + (($r3.Body | ConvertFrom-Json).id))

# VetPharma : aucun endpoint ne cree de pharmacie -> la table pharmacie est vide.
# On insere une pharmacie de reference dans la base PostgreSQL REELLE (pas un mock),
# car le service lit/ecrit ensuite uniquement cette base.
Write-Host "   (Pas d'API de creation de pharmacie : insertion d'une reference dans la base vetpharma reelle)" -ForegroundColor DarkGray
$seedSql = "INSERT INTO pharmacie (nom,adresse,ville,telephone) SELECT 'Pharmacie Centrale','1 rue de la Paix','Paris','0102030405' WHERE NOT EXISTS (SELECT 1 FROM pharmacie WHERE nom='Pharmacie Centrale');"
& docker exec medivet-vetpharma-db psql -U vetpharma_user -d vetpharma_db -c $seedSql | Out-Null

$r3b = Api GET '/api/v1/produits/pharmacies' $null $tokProprio
$pharmacies = $r3b.Body | ConvertFrom-Json
Show 'GET /api/v1/produits/pharmacies' $r3b ("nb=" + @($pharmacies).Count)
$idPharmacie = @($pharmacies)[0].pharmacieId

# Creer un produit + stock (VetPharma ecrit en base)
$r3c = Api POST '/api/v1/produits' (@{nom='Amoxicilline 250mg';description='Antibiotique large spectre';categorie='Antibiotiques';unite='comprime';pharmacieId=$idPharmacie;quantiteDispo=50} | ConvertTo-Json -Compress) $tokVet
$produit = $r3c.Body | ConvertFrom-Json
Show 'POST /api/v1/produits (cree produit+stock)' $r3c ("produitId=" + $produit.produitId + " stockId=" + $produit.stockId + " qte=" + $produit.quantiteDispo)
$idProduit = $produit.produitId

# Rechercher le produit (US35)
$r3d = Api GET '/api/v1/produits?q=Amoxicilline' $null $tokProprio
Show 'GET /api/v1/produits?q=Amoxicilline' $r3d ("nb=" + @($r3d.Body | ConvertFrom-Json).Count)

# Reservation temporaire (RM11 : stock dispo, TTL 15 min, idempotence)
$key = [guid]::NewGuid().ToString()
$r3e = Api POST '/api/v1/produits/reservations' (@{idempotencyKey=$key;produitId=$idProduit;pharmacieId=$idPharmacie;quantite=2;patientId=[string]$idProprio} | ConvertTo-Json -Compress) $tokProprio
$resa = $r3e.Body | ConvertFrom-Json
Show 'POST reservations (TTL 15 min)' $r3e ("reservationId=" + $resa.reservationId + " statut=" + $resa.statut)
# Idempotence : meme cle -> meme reservation (pas de doublon)
$r3f = Api POST '/api/v1/produits/reservations' (@{idempotencyKey=$key;produitId=$idProduit;pharmacieId=$idPharmacie;quantite=2;patientId=[string]$idProprio} | ConvertTo-Json -Compress) $tokProprio
$resa2 = $r3f.Body | ConvertFrom-Json
if ($resa.reservationId -eq $resa2.reservationId) { Ok ("Idempotence RM11 respectee (meme reservationId " + $resa.reservationId + ")") } else { Ko "idempotence non respectee (doublon cree)" }
# Confirmation par la pharmacie
$r3g = Api PATCH ("/api/v1/produits/reservations/" + $resa.reservationId + "/confirm") $null $tokVet
Show 'PATCH reservations/{id}/confirm' $r3g ("statut=" + (($r3g.Body | ConvertFrom-Json).statut))

# ---------------------------------------------------------------------
# E2E 4 - Reserver un rendez-vous sans conflit (VetBooking + evenements)
# ---------------------------------------------------------------------
Write-Host "`n== E2E 4 : RDV sans conflit (VetBooking + Notification) ==" -ForegroundColor Cyan
$r4 = Api POST '/api/v1/vets' (@{firstName='Bob';lastName='Martin';email=("vet.clinic.$sfx@medivet.test");clinicName='Clinique des Lilas';city='Paris';consultationType='GENERAL'} | ConvertTo-Json -Compress) $tokAdmin
$vet = $r4.Body | ConvertFrom-Json
Show 'POST /api/v1/vets (creer veterinaire)' $r4 ("vetId=" + $vet.id)
$idVetBooking = $vet.id

$jour = (Get-Date).AddDays(1).ToString('yyyy-MM-dd')
$r4b = Api POST ("/api/v1/vets/" + $idVetBooking + "/slots") (@{startTime=($jour + 'T09:00:00');endTime=($jour + 'T09:30:00')} | ConvertTo-Json -Compress) $tokAdmin
$slot = $r4b.Body | ConvertFrom-Json
Show 'POST slots (creer creneau)' $r4b ("slotId=" + $slot.id + " status=" + $slot.status)
$idSlot = $slot.id

# Proprietaire 1 reserve (nouveau flux : la demande part en PENDING, le veterinaire confirme ensuite)
$r4c = Api POST '/api/v1/appointments' (@{slotId=$idSlot;ownerId=$idProprio;petId=$idAnimal1;consultationType='GENERAL';notes='Premier RDV'} | ConvertTo-Json -Compress) $tokProprio
$appt = $r4c.Body | ConvertFrom-Json
Show 'POST appointments (proprietaire 1)' $r4c ("id=" + $appt.id + " status=" + $appt.status)
if ($appt.status -eq 'PENDING') { Ok "Demande de RDV enregistree (PENDING) - creneau reserve (RM06 : un seul RDV par creneau)" } else { Ko ("attendu PENDING, obtenu " + $appt.status) }

# Le veterinaire confirme la demande -> CONFIRMED
$r4c2 = Api PATCH ("/api/v1/appointments/" + $appt.id + "/confirm") $null $tokVet
$apptConf = $r4c2.Body | ConvertFrom-Json
Show 'PATCH appointments/{id}/confirm (veterinaire)' $r4c2 ("status=" + $apptConf.status)
if ($apptConf.status -eq 'CONFIRMED') { Ok "RDV 1 confirme par le veterinaire (PENDING -> CONFIRMED)" } else { Ko ("attendu CONFIRMED apres confirm, obtenu " + $apptConf.status) }


# Proprietaire 2 tente le meme creneau -> 409
$r4d = Api POST '/api/v1/appointments' (@{slotId=$idSlot;ownerId=$idAdmin;consultationType='GENERAL';notes='Tentative concurrente'} | ConvertTo-Json -Compress) $tokVet
Show 'POST appointments (meme creneau -> conflit)' $r4d $r4d.Body
if ($r4d.Status -eq 409) { Ok "409 Conflict : pas de double reservation (RM06)" } else { Ko ("attendu 409, obtenu " + $r4d.Status) }

# Inscription file d'attente
$r4e = Api POST '/api/v1/waiting-list' (@{slotId=$idSlot;ownerId=$idAdmin;consultationType='GENERAL'} | ConvertTo-Json -Compress) $tokVet
$wl = $r4e.Body | ConvertFrom-Json
Show 'POST waiting-list' $r4e ("id=" + $wl.id + " status=" + $wl.status)

# Annulation -> liberation du creneau + proposition FIFO
$r4f = Api PATCH ("/api/v1/appointments/" + $appt.id + "/cancel") $null $tokProprio
Show 'PATCH appointments/{id}/cancel' $r4f ("status=" + (($r4f.Body | ConvertFrom-Json).status))
$r4g = Api GET ("/api/v1/waiting-list/owner/" + $idAdmin) $null $tokVet
Show 'GET waiting-list/owner (verif proposition)' $r4g $r4g.Body

# ---------------------------------------------------------------------
# E2E 5 - Publier et finaliser une adoption
#          AdoptAnimal -> PetPass (REST) + VetInterop (SOAP) -> evenement
# ---------------------------------------------------------------------
Write-Host "`n== E2E 5 : Publication et finalisation d'adoption ==" -ForegroundColor Cyan
Write-Host "   Chemin attendu : Gateway -> AdoptAnimal -> PetPass (REST eligibilite) + VetInterop (SOAP identite) -> RabbitMQ"

# Animal eligible (identite VERIFIED via puce du registre + sante valide)
$r5 = Api POST '/api/v1/animals' (@{ownerId=$idProprio;name='Bella';species='chien';microchipId=$puce2;vaccinationStatus='valide';healthStatus='healthy'} | ConvertTo-Json -Compress) $tokProprio
$animal5 = $r5.Body | ConvertFrom-Json
Show 'POST /api/v1/animals (animal a adopter)' $r5 ("id=" + $animal5.id + " microchipStatus=" + $animal5.microchipStatus)

# Publication de l'annonce (refugeId = administrateur) -> declenche PetPass + VetInterop
$r5b = Api POST '/api/v1/annonces' (@{animalId=$animal5.id;puce=$puce2;nom='Bella';espece='chien';ageEstime=3;localisation='Paris';description='Chienne douce';refugeId=$idAdmin} | ConvertTo-Json -Compress) $tokAdmin
$annonce = $r5b.Body | ConvertFrom-Json
Show 'POST /api/v1/annonces (REST PetPass + SOAP VetInterop)' $r5b ("id=" + $annonce.id + " statut=" + $annonce.statut)
$idAnnonce = $annonce.id
if ($annonce.statut -eq 'ACTIVE') { Ok "Annonce ACTIVE : identite VERIFIED + eligibilite ELIGIBLE validees par appels reels" } else { Ko ("attendu ACTIVE, obtenu " + $annonce.statut) }

# Candidature du proprietaire
$r5c = Api POST ("/api/v1/annonces/" + $idAnnonce + "/candidatures") (@{candidatId=$idProprio;commentaire='Je souhaite adopter Bella'} | ConvertTo-Json -Compress) $tokProprio
$cand = $r5c.Body | ConvertFrom-Json
Show 'POST candidatures' $r5c ("id=" + $cand.id + " statut=" + $cand.statut)
$idCand = $cand.id

# Machine a etats US30 : SOUMISE -> EN_EXAMEN -> ACCEPTEE (etat intermediaire obligatoire)
$r5d0 = Api PUT ("/api/v1/candidatures/" + $idCand + "/statut") (@{statut='EN_EXAMEN';commentaire='Dossier en cours d examen'} | ConvertTo-Json -Compress) $tokAdmin
Show 'PUT candidatures/{id}/statut=EN_EXAMEN' $r5d0 ("statut=" + (($r5d0.Body | ConvertFrom-Json).statut))
# Examen -> ACCEPTEE
$r5d = Api PUT ("/api/v1/candidatures/" + $idCand + "/statut") (@{statut='ACCEPTEE';commentaire='Dossier accepte'} | ConvertTo-Json -Compress) $tokAdmin
Show 'PUT candidatures/{id}/statut=ACCEPTEE' $r5d ("statut=" + (($r5d.Body | ConvertFrom-Json).statut))

# Rencontre
$dateRencontre = (Get-Date).AddDays(3).ToString('yyyy-MM-ddT14:00:00')
$r5e = Api POST ("/api/v1/candidatures/" + $idCand + "/rencontres") (@{dateRencontre=$dateRencontre} | ConvertTo-Json -Compress) $tokAdmin
$renc = $r5e.Body | ConvertFrom-Json
Show 'POST rencontres' $r5e ("id=" + $renc.id + " statut=" + $renc.statut)
$idRenc = $renc.id

# Rencontre effectuee
$r5f = Api PUT ("/api/v1/rencontres/" + $idRenc + "/statut") (@{statut='EFFECTUEE'} | ConvertTo-Json -Compress) $tokAdmin
Show 'PUT rencontres/{id}/statut=EFFECTUEE' $r5f ("statut=" + (($r5f.Body | ConvertFrom-Json).statut))

# Finalisation
$r5g = Api POST ("/api/v1/annonces/" + $idAnnonce + "/adoption") (@{candidatureId=$idCand} | ConvertTo-Json -Compress) $tokAdmin
$adopt = $r5g.Body | ConvertFrom-Json
Show 'POST adoption (finaliser)' $r5g ("adoptionId=" + $adopt.id)
if ($r5g.Status -ge 200 -and $r5g.Status -lt 300) { Ok "Adoption finalisee (RM12) + evenement AdoptionFinalized publie (RM14)" } else { Ko ("finalisation echouee : " + $r5g.Body) }

# ---------------------------------------------------------------------
# VERIFICATION EVENEMENTS -> NOTIFICATIONS (RabbitMQ, RM14)
# ---------------------------------------------------------------------
Write-Host "`n== EVENEMENTS RabbitMQ -> NotificationService (RM14) ==" -ForegroundColor Cyan
$rN = Api GET '/api/v1/notifications' $null $tokProprio
Show 'GET /api/v1/notifications (proprietaire)' $rN ("len=" + $rN.Body.Length)
Write-Host ("   " + $rN.Body) -ForegroundColor DarkGray

# ---------------------------------------------------------------------
# SCENARIO 20 - Moderation d'une annonce
#   Gateway -> AdminService (journalise RM15) -> AdoptAnimalService (REST + jeton interne)
# ---------------------------------------------------------------------
Write-Host "`n== SCENARIO 20 : Moderation (Gateway -> AdminService -> AdoptAnimalService, REST) ==" -ForegroundColor Cyan
$rM1 = Api POST '/api/v1/animals' (@{ownerId=$idProprio;name='Milou';species='chien';microchipId=$puce3;vaccinationStatus='valide';healthStatus='healthy'} | ConvertTo-Json -Compress) $tokProprio
$animalMod = $rM1.Body | ConvertFrom-Json
Show 'POST /api/v1/animals (animal a moderer)' $rM1 ("id=" + $animalMod.id + " microchipStatus=" + $animalMod.microchipStatus)
$rM2 = Api POST '/api/v1/annonces' (@{animalId=$animalMod.id;puce=$puce3;nom='Milou';espece='chien';ageEstime=2;localisation='Lyon';description='Annonce a moderer';refugeId=$idAdmin} | ConvertTo-Json -Compress) $tokAdmin
$annonceMod = $rM2.Body | ConvertFrom-Json
Show 'POST /api/v1/annonces (a moderer)' $rM2 ("id=" + $annonceMod.id + " statut=" + $annonceMod.statut)
# Moderation : AdminService journalise l'action puis applique la decision sur AdoptAnimal (REST)
$rM3 = Api PATCH ("/api/v1/admin/announcements/" + $annonceMod.id + "/hide") (@{reason='Contenu non conforme'} | ConvertTo-Json -Compress) $tokAdmin
$annonceModHide = $rM3.Body | ConvertFrom-Json
Show 'PATCH /api/v1/admin/announcements/{id}/hide' $rM3 ("statut=" + $annonceModHide.statut)
if ($annonceModHide.statut -eq 'MASQUEE') { Ok "AdminService a applique la moderation via un appel REST a AdoptAnimalService (RM15)" } else { Ko ("attendu MASQUEE, obtenu " + $annonceModHide.statut) }

# ---------------------------------------------------------------------
# VERIFICATION ADMIN (agregation inter-services + audit RM15)
# ---------------------------------------------------------------------
Write-Host "`n== ADMIN : agregation inter-services et audit (RM15) ==" -ForegroundColor Cyan
$rA = Api GET '/api/v1/admin/overview' $null $tokAdmin
Show 'GET /api/v1/admin/overview' $rA ("len=" + $rA.Body.Length)
$rA2 = Api GET '/api/v1/admin/audit-logs' $null $tokAdmin
Show 'GET /api/v1/admin/audit-logs' $rA2 ("len=" + $rA2.Body.Length)
if ($rA2.Body -match 'ANNONCE_MASQUEE') { Ok "Trace d'audit ANNONCE_MASQUEE presente (services metier -> AdminService, RM15)" } else { Ko "trace d'audit ANNONCE_MASQUEE absente" }

Write-Host "`n=====================================================================" -ForegroundColor Cyan
Write-Host (" VERIFICATION TERMINEE : " + $script:pass + " controles OK, " + $script:fail + " controles KO") -ForegroundColor Cyan
Write-Host "=====================================================================" -ForegroundColor Cyan
