# Ouvre les ports de la caisse dans le pare-feu Windows, pour le réseau local UNIQUEMENT
# (le Wi-Fi est souvent classé « Public » par Windows, ce qui bloque les téléphones),
# et désactive les règles « bloquer Node.js » créées quand on a refusé la fenêtre du pare-feu.
#   -IfMissing : ne fait rien si tout est déjà en ordre ; sinon demande les droits administrateur (une fois).
param(
  [int]$Port = 3000,
  [int]$HttpsPort = 3443,
  [string]$RuleName = 'Caisse Gros et Detail (reseau local)',
  [switch]$IfMissing
)
$ErrorActionPreference = 'Stop'
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

# Lecture des règles par l'interface COM du pare-feu : 0,2 s au lieu de plusieurs secondes avec Get-NetFirewallRule
# (ce script tourne à chaque démarrage de la caisse). Direction 1 = entrée ; Action 0 = bloquer, 1 = autoriser.
$fwRules = @((New-Object -ComObject HNetCfg.FwPolicy2).Rules)
# Règles qui bloquent node.exe en entrée (elles l'emportent sur toute autorisation)
function Get-NodeBlocks {
  @($fwRules | Where-Object { $_.Direction -eq 1 -and $_.Action -eq 0 -and $_.Enabled -and $_.ApplicationName -like '*\node.exe' })
}
# Une règle de la caisse qui autorise déjà les deux ports ?
function Test-Allowed {
  foreach ($r in ($fwRules | Where-Object { $_.Direction -eq 1 -and $_.Action -eq 1 -and $_.Enabled -and $_.Name -like 'Caisse*' })) {
    $ports = "$($r.LocalPorts)" -split ','
    if ($ports -contains "$Port" -and $ports -contains "$HttpsPort") { return $true }
  }
  return $false
}

if ($IfMissing -and (Test-Allowed) -and -not (Get-NodeBlocks).Count) { exit 0 }

if (-not $isAdmin) {
  if (-not $IfMissing) { throw 'Droits administrateur nécessaires.' }
  Write-Host ''
  Write-Host '  Ouverture du pare-feu pour que les téléphones et tablettes puissent se connecter.'
  Write-Host '  Windows va demander l''autorisation : répondez « Oui ».'
  try {
    $argList = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-Port', $Port, '-HttpsPort', $HttpsPort, '-RuleName', "`"$RuleName`"")
    Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList $argList
  } catch {
    Write-Warning 'Autorisation refusée : les téléphones risquent de ne pas pouvoir se connecter. Relancez demarrer.bat pour réessayer.'
  }
  exit 0
}

Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $RuleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port, $HttpsPort `
  -Profile Any -RemoteAddress LocalSubnet -Description 'Logiciel de caisse : accès des téléphones et tablettes du magasin' | Out-Null
foreach ($b in (Get-NodeBlocks)) { $b.Enabled = $false }
Write-Host "  Pare-feu : ports $Port et $HttpsPort ouverts pour le réseau local."
