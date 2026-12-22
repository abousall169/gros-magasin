# « Wi-Fi de la caisse » : pilote le point d'accès mobile de Windows 10/11 (l'ordinateur crée son propre Wi-Fi).
# Les téléphones s'y connectent directement et trouvent toujours la caisse à la même adresse (192.168.137.1),
# même si la box du magasin isole les appareils entre eux.
#   -Action status | start | stop | configure
#   configure lit le nom et le mot de passe dans les variables d'environnement GM_HS_SSID et GM_HS_PASS
#   (pas en argument, pour éviter les problèmes de guillemets et de caractères spéciaux).
# Répond une ligne JSON : { ok, code?, detail?, state, clients, max, ssid, passphrase, profile }
param([ValidateSet('status', 'start', 'stop', 'configure')][string]$Action = 'status')
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

function Send-Result($o) { $o | ConvertTo-Json -Compress; exit 0 }
function Send-Error([string]$code, [string]$detail) { Send-Result @{ ok = $false; code = $code; detail = $detail } }

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]
  $null = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]
  $null = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]
} catch { Send-Error 'unsupported' $_.Exception.Message }

$methods = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$asTaskOp = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$asTaskAction = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait-Op($op) {
  $task = $asTaskOp.MakeGenericMethod([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult]).Invoke($null, @($op))
  if (-not $task.Wait(30000)) { Send-Error 'timeout' 'Windows ne répond pas' }
  $task.Result
}
function Wait-Action($op) {
  $task = $asTaskAction.Invoke($null, @($op))
  if (-not $task.Wait(30000)) { Send-Error 'timeout' 'Windows ne répond pas' }
}

try {
  # Connexion partagée : celle qui a Internet, sinon n'importe quelle connexion active (réseau local seul).
  $NI = [Windows.Networking.Connectivity.NetworkInformation]
  $profile = $NI::GetInternetConnectionProfile()
  if (-not $profile) {
    $profile = $NI::GetConnectionProfiles() | Where-Object { [int]$_.GetNetworkConnectivityLevel() -ge 1 } | Select-Object -First 1
  }
  if (-not $profile) { Send-Error 'no-network' '' }

  $TM = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]
  $cap = $TM::GetTetheringCapabilityFromConnectionProfile($profile)
  if ("$cap" -ne 'Enabled') { Send-Error 'capability' "$cap" }
  $m = $TM::CreateFromConnectionProfile($profile)

  function Get-State { "$($m.TetheringOperationalState)" }
  function Start-Hotspot {
    if ((Get-State) -eq 'On') { return }
    $r = Wait-Op ($m.StartTetheringAsync())
    if ("$($r.Status)" -ne 'Success') {
      $code = if ("$($r.Status)" -eq 'WiFiDeviceOff') { 'wifi-off' } else { 'start-failed' }
      Send-Error $code ("$($r.Status) $($r.AdditionalErrorMessage)").Trim()
    }
  }
  function Stop-Hotspot {
    if ((Get-State) -eq 'Off') { return }
    $r = Wait-Op ($m.StopTetheringAsync())
    if ("$($r.Status)" -ne 'Success') { Send-Error 'stop-failed' ("$($r.Status) $($r.AdditionalErrorMessage)").Trim() }
  }

  switch ($Action) {
    'start' { Start-Hotspot }
    'stop' { Stop-Hotspot }
    'configure' {
      $cfg = $m.GetCurrentAccessPointConfiguration()
      if ($env:GM_HS_SSID) { $cfg.Ssid = $env:GM_HS_SSID }
      if ($env:GM_HS_PASS) { $cfg.Passphrase = $env:GM_HS_PASS }
      $wasOn = (Get-State) -eq 'On'
      Wait-Action ($m.ConfigureAccessPointAsync($cfg))
      # Le nouveau nom / mot de passe ne s'applique qu'au rallumage
      if ($wasOn) { Stop-Hotspot; Start-Sleep -Seconds 2; Start-Hotspot }
    }
  }
  if ($Action -ne 'status') { Start-Sleep -Milliseconds 800 }

  $cfg = $m.GetCurrentAccessPointConfiguration()
  Send-Result @{
    ok         = $true
    state      = Get-State
    clients    = [int]$m.ClientCount
    max        = [int]$m.MaxClientCount
    ssid       = "$($cfg.Ssid)"
    passphrase = "$($cfg.Passphrase)"
    profile    = "$($profile.ProfileName)"
  }
} catch {
  Send-Error 'error' $_.Exception.Message
}
