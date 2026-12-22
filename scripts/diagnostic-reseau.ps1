# Diagnostic réseau : pourquoi un téléphone connecté au même Wi-Fi n'arrive pas à ouvrir la caisse ?
# À lancer sur l'ordinateur serveur PENDANT qu'un téléphone est connecté au même Wi-Fi (écran du téléphone allumé).
# Ne modifie rien : il lit la configuration et regarde quels appareils l'ordinateur voit sur le réseau.
param([int]$Port = 3000, [int]$HttpsPort = 3443)
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
function Titre($t) { Write-Host ''; Write-Host "== $t ==" -ForegroundColor Cyan }
function Ok($t) { Write-Host "  [OK] $t" -ForegroundColor Green }
function Ko($t) { Write-Host "  [PROBLEME] $t" -ForegroundColor Red }
function Info($t) { Write-Host "  $t" }
$problemes = 0

Titre 'Logiciel de caisse'
$ecoute = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue
if ($ecoute) { Ok "La caisse tourne sur cet ordinateur (port $Port)." }
else { Ko "La caisse ne tourne pas : lancez demarrer.bat puis relancez ce diagnostic."; $problemes++ }

Titre 'Connexion de cet ordinateur'
$wifi = netsh wlan show interfaces | Out-String
$ssid = if ($wifi -match '(?m)^\s*SSID\s*:\s*(.+)$') { $Matches[1].Trim() } else { $null }
$bande = if ($wifi -match '(?m)^\s*(Bande|Band)\s*:\s*(.+)$') { $Matches[2].Trim() } else { $null }
$confs = @(Get-NetIPConfiguration -ErrorAction SilentlyContinue | Where-Object { $_.IPv4Address -and $_.IPv4DefaultGateway })
if (-not $confs.Count) { Ko "Cet ordinateur n'est relié à aucune box (ni Wi-Fi ni câble)."; $problemes++ }
foreach ($c in $confs) {
  $ip = $c.IPv4Address.IPAddress
  $type = if ($c.InterfaceAlias -match 'Wi-?Fi|Sans fil|Wireless') { "Wi-Fi « $ssid »$(if ($bande) { " ($bande)" })" } else { "câble ($($c.InterfaceAlias))" }
  Info "Relié par $type : adresse $ip, box $($c.IPv4DefaultGateway.NextHop), réseau classé « $($c.NetProfile.NetworkCategory) »"
}
# Prise réseau (câble) branchée mais sans adresse donnée par la box
Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' -and $_.PhysicalMediaType -match '802\.3' } | ForEach-Object {
  $a = Get-NetIPAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($a -and $a.IPAddress -like '169.254.*') {
    Info "Remarque : le câble réseau (« $($_.Name) ») est branché mais la box ne lui donne pas d'adresse : essayez une autre prise LAN de la box ou un autre câble."
  }
}

Titre 'Pare-feu Windows'
$rules = @((New-Object -ComObject HNetCfg.FwPolicy2).Rules)
$autorise = $false
foreach ($r in ($rules | Where-Object { $_.Direction -eq 1 -and $_.Action -eq 1 -and $_.Enabled -and $_.Name -like 'Caisse*' })) {
  if (("$($r.LocalPorts)" -split ',') -contains "$Port") { $autorise = $true }
}
$blocages = @($rules | Where-Object { $_.Direction -eq 1 -and $_.Action -eq 0 -and $_.Enabled -and $_.ApplicationName -like '*\node.exe' })
if ($autorise) { Ok "Les ports de la caisse sont ouverts pour le réseau local." }
else { Ko "Les ports de la caisse ne sont pas ouverts : relancez demarrer.bat et répondez « Oui » à la demande d'autorisation."; $problemes++ }
if ($blocages.Count) { Ko "$($blocages.Count) règle(s) bloquent Node.js : relancez demarrer.bat et répondez « Oui »."; $problemes++ }
$tiers = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName FirewallProduct -ErrorAction SilentlyContinue | ForEach-Object { $_.displayName })
if ($tiers.Count) { Ko "Pare-feu d'un antivirus détecté ($($tiers -join ', ')) : autorisez-y les ports $Port et $HttpsPort, ou « node.exe »."; $problemes++ }

Titre 'Appareils que cet ordinateur voit sur le réseau'
$autres = @()
foreach ($c in $confs) {
  $moi = $c.IPv4Address.IPAddress
  $box = $c.IPv4DefaultGateway.NextHop
  $prefixe = ($moi -split '\.')[0..2] -join '.'
  if ($c.IPv4Address.PrefixLength -ne 24) { Info "Réseau en /$($c.IPv4Address.PrefixLength) : seul $prefixe.* est examiné." }
  $pings = 1..254 | ForEach-Object { $p = New-Object System.Net.NetworkInformation.Ping; @{ ip = "$prefixe.$_"; t = $p.SendPingAsync("$prefixe.$_", 800) } }
  try { [System.Threading.Tasks.Task]::WaitAll([System.Threading.Tasks.Task[]]($pings | ForEach-Object { $_.t })) } catch {}
  Start-Sleep -Milliseconds 500
  $vus = Get-NetNeighbor -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object {
    $_.IPAddress -like "$prefixe.*" -and $_.IPAddress -notin @($moi, $box, "$prefixe.255") -and
    $_.State -notin 'Unreachable', 'Incomplete' -and $_.LinkLayerAddress -notmatch '^(00-00-00-00-00-00|FF-FF-FF-FF-FF-FF)$' }
  $autres += @($vus | ForEach-Object { $_.IPAddress })
}
if ($autres.Count) {
  Ok "$($autres.Count) autre(s) appareil(s) visible(s) : $($autres -join ', ')"
  Info "Si votre téléphone en fait partie (son adresse IP est dans Paramètres › Wi-Fi › nom du Wi-Fi), le réseau est bon :"
  Info "tapez sur le téléphone l'adresse complète avec http:// (voir plus bas), dans Chrome ou Safari."
} else {
  Ko "Aucun autre appareil visible à part la box."
  Info "Si un téléphone est connecté au même Wi-Fi en ce moment (écran allumé), c'est la BOX qui isole les"
  Info "appareils Wi-Fi entre eux (« isolation SSID / AP isolation », ou téléphone sur le Wi-Fi invité)."
  Info "Aucun réglage de cet ordinateur ne peut contourner ça. Solutions, au choix :"
  Info "  1. Brancher cet ordinateur à la box par un câble Ethernet (prise LAN1) : l'isolation ne bloque"
  Info "     en général que les appareils Wi-Fi entre eux, pas un ordinateur branché en câble."
  Info "  2. Désactiver l'isolation dans la box : ouvrir https://$(if ($confs.Count) { $confs[0].IPv4DefaultGateway.NextHop } else { '192.168.1.1' }) (identifiant et mot de passe sous la box),"
  Info "     menu Wi-Fi / WLAN › réglages du nom du Wi-Fi (SSID) › décocher « Isolation » (SSID Isolation, AP Isolation)."
  Info "     Sur beaucoup de box d'opérateur (ex. ZTE d'Orange), ce réglage est caché au compte de l'étiquette :"
  Info "     appelez le service client et demandez de « désactiver l'isolation Wi-Fi entre les appareils »."
  Info "  3. Utiliser le « Wi-Fi de la caisse » (Paramètres › Connecter un appareil) : les téléphones se"
  Info "     connectent directement à cet ordinateur, sans passer par la box."
  $problemes++
}

Titre 'Adresses à taper sur le téléphone (connecté au même Wi-Fi)'
foreach ($c in $confs) {
  $ip = $c.IPv4Address.IPAddress
  Info "Première fois sur l'appareil : http://${ip}:$Port/install     puis : https://${ip}:$HttpsPort"
  Info "(Sans certificat installé : http://${ip}:$Port , sans caméra ni vente hors ligne)"
}
Info "Tapez bien « http:// » au début. Sur iPhone avec Chrome : Réglages › Chrome › autoriser « Réseau local »."

Write-Host ''
if ($problemes) { Write-Host "  Résultat : $problemes problème(s) trouvé(s) ci-dessus." -ForegroundColor Yellow }
else { Write-Host '  Résultat : aucun problème trouvé du côté de cet ordinateur.' -ForegroundColor Green }
