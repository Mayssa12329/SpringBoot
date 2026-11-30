$GW='http://localhost:8080'
$tmp=Join-Path $env:TEMP 'medivet_dbg.txt'
$bf =Join-Path $env:TEMP 'medivet_dbg_body.json'
# login admin (fichier pour eviter les soucis de quoting)
[System.IO.File]::WriteAllText($bf, '{"email":"admin@medivet.fr","motDePasse":"Admin@123"}', (New-Object System.Text.UTF8Encoding($false)))
$lr = & curl.exe -s -X POST "$GW/api/v1/auth/connexion" -H "Content-Type: application/json" --data-binary "@$bf"
Write-Host "LOGIN RESP: $lr"
$tok = ($lr | ConvertFrom-Json).token
Write-Host "TOKEN len=$($tok.Length)"

$code = & curl.exe -s -o $tmp -w '%{http_code}' -X POST "$GW/api/v1/reports" -H "Authorization: Bearer $tok" -F 'species=chien' -F 'category=BLESSE' -F 'description=Chien blesse sur la route' -F 'severity=4' -F 'latitude=36.75' -F 'longitude=10.15'
Write-Host "MULTIPART STATUS=$code"
Write-Host "MULTIPART BODY:" (Get-Content $tmp -Raw)

# variante : envoyer un fichier factice nomme photo (test @RequestPart) - non requis, on teste juste les champs
Write-Host "----- test avec categorie minuscule -----"
$code2 = & curl.exe -s -o $tmp -w '%{http_code}' -X POST "$GW/api/v1/reports" -H "Authorization: Bearer $tok" -F 'species=chien' -F 'category=BLESSE' -F 'description=Chien blesse' -F 'severity=4' -F 'latitude=36.75' -F 'longitude=10.15'
Write-Host "STATUS2=$code2 BODY2:" (Get-Content $tmp -Raw)
