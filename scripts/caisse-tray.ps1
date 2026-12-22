# Icône « Caisse » du bureau : démarre le serveur de la caisse SANS fenêtre noire, ouvre la caisse dans sa propre
# fenêtre (comme une application) et place une icône près de l'horloge : Ouvrir la caisse / Arrêter la caisse.
# Fermer la fenêtre de la caisse demande s'il faut aussi arrêter le serveur (les téléphones en dépendent).
# Lancé par le raccourci créé avec creer-icone-bureau.bat (via « conhost --headless » : aucune fenêtre visible).
#   -SansFenetre : démarre le serveur et l'icône sans ouvrir la fenêtre (démarrage avec Windows).
param([switch]$SansFenetre)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$root = Split-Path -Parent $PSScriptRoot
$port = if ($env:PORT) { [int]$env:PORT } else { 3000 }
$httpsPort = if ($env:HTTPS_PORT) { [int]$env:HTTPS_PORT } else { 3443 }
$url = "http://localhost:$port"
$dataRoot = if ($env:GM_DATA_DIR) { $env:GM_DATA_DIR } else { Join-Path $root 'data' }
$logDir = Join-Path $dataRoot 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$logOut = Join-Path $logDir 'serveur.sortie.log'
$logErr = Join-Path $logDir 'serveur.erreurs.log'
$logIcone = Join-Path $logDir 'icone.log'
# Profil de navigateur réservé à la fenêtre de la caisse : on sait ainsi quand cette fenêtre est fermée
$profileDir = Join-Path $env:LOCALAPPDATA "CaisseGrosDetail\fenetre-$port"

function Write-Journal($msg) { try { "[$(Get-Date -Format s)] $msg" | Add-Content -Path $logIcone -Encoding UTF8 } catch {} }

$ProgressPreference = 'SilentlyContinue'
# Fenêtre invisible servant de « parent » aux messages, pour qu'ils passent devant les autres fenêtres
$owner = New-Object System.Windows.Forms.Form -Property @{
  TopMost = $true; ShowInTaskbar = $false; Opacity = 0; FormBorderStyle = 'None'
  StartPosition = 'Manual'; Location = (New-Object System.Drawing.Point(-3000, -3000)); Size = (New-Object System.Drawing.Size(1, 1))
}
function Show-Message([string]$text, [string]$icon = 'Information', [string]$buttons = 'OK') {
  $owner.Show(); $owner.Activate()
  try { return [System.Windows.Forms.MessageBox]::Show($owner, $text, 'Caisse', $buttons, $icon) } finally { $owner.Hide() }
}

function Test-Caisse {
  try { return (Invoke-RestMethod "http://127.0.0.1:$port/api/health" -TimeoutSec 2).app -eq 'grand-magasin' } catch { return $false }
}

# ---- Fenêtre de la caisse (Edge ou Chrome en mode application, sans barre d'adresse) ----
$browser = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

function Open-Window([string]$path = '') {
  if ($browser) {
    # Pas d'écran de bienvenue, pas de connexion automatique au compte Microsoft ni de synchronisation dans cette fenêtre
    Start-Process -FilePath $browser -ArgumentList @("--app=$url/$path", "--user-data-dir=`"$profileDir`"", '--no-first-run',
      '--no-default-browser-check', '--disable-sync', '--disable-features=msImplicitSignin')
  } else {
    Start-Process "$url/$path"   # navigateur par défaut
  }
}
# Processus du navigateur qui affichent la fenêtre de la caisse. -Principal : seulement le processus principal
# (les processus annexes « --type=… », comme le rapport de plantage, peuvent survivre à la fenêtre).
function Get-WindowProcesses([switch]$Principal) {
  if (-not $browser) { return @() }
  $needle = $profileDir.ToLowerInvariant()
  @(Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" -ErrorAction SilentlyContinue |
      Where-Object { $_.CommandLine -and $_.CommandLine.ToLowerInvariant().Contains($needle) -and
        (-not $Principal -or $_.CommandLine -notmatch '--type=') })
}
function Close-Window {
  foreach ($p in (Get-WindowProcesses)) {
    try { $proc = Get-Process -Id $p.ProcessId -ErrorAction Stop; if ($proc.MainWindowHandle -ne 0) { [void]$proc.CloseMainWindow() } } catch {}
  }
  Start-Sleep -Milliseconds 1500
  foreach ($p in (Get-WindowProcesses)) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
}

# ---- Une seule icône à la fois : un 2e double-clic rouvre simplement la fenêtre ----
$created = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\CaisseGrosDetail-$port", [ref]$created)
if (-not $created) {
  foreach ($i in 1..60) { if (Test-Caisse) { break }; Start-Sleep -Milliseconds 500 }
  Open-Window
  exit 0
}

# ---- Déjà en marche (démarrage automatique avec Windows, ou demarrer.bat) : on ouvre juste la fenêtre ----
if (Test-Caisse) {
  if (-not $SansFenetre) { Open-Window }
  $mutex.ReleaseMutex()
  exit 0
}

# ---- Node.js ----
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
  $node = @("$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $node) {
  if ((Show-Message "Node.js n'est pas installé sur cet ordinateur : la caisse en a besoin.`n`nOuvrir la page de téléchargement ? (prenez la version « LTS », puis relancez la caisse)" 'Warning' 'YesNo') -eq 'Yes') {
    Start-Process 'https://nodejs.org/fr/download'
  }
  exit 1
}

# ---- Première installation des composants (Internet nécessaire une seule fois) ----
if (-not (Test-Path (Join-Path $root 'node_modules\express'))) {
  [void](Show-Message "Première installation : la caisse télécharge ses composants (Internet nécessaire, 1 à 3 minutes).`n`nCliquez OK puis patientez : la caisse s'ouvrira toute seule.")
  $npm = Join-Path (Split-Path $node) 'npm.cmd'
  $p = Start-Process -FilePath $env:ComSpec -ArgumentList "/d /c `"`"$npm`" install --omit=dev --no-audit --no-fund > `"$logDir\installation.log`" 2>&1`"" `
    -WorkingDirectory $root -WindowStyle Hidden -PassThru -Wait
  if ($p.ExitCode) {
    [void](Show-Message "L'installation a échoué. Vérifiez la connexion Internet puis relancez la caisse.`n`nDétail : $logDir\installation.log" 'Error')
    exit 1
  }
}

# ---- Pare-feu (demande l'autorisation administrateur une seule fois si nécessaire) ----
try { & (Join-Path $PSScriptRoot 'pare-feu.ps1') -IfMissing -Port $port -HttpsPort $httpsPort | Out-Null } catch { Write-Journal "Pare-feu : $($_.Exception.Message)" }

# ---- Serveur (sans fenêtre ; son entrée est un tuyau : le fermer l'arrête proprement) ----
$script:server = $null
$script:stopping = $false
function Start-Server {
  foreach ($f in @($logOut, $logErr)) { if (Test-Path $f) { Copy-Item -Force $f "$f.precedent" } }
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $env:ComSpec
  $psi.Arguments = "/d /c `"`"$node`" --disable-warning=ExperimentalWarning `"$root\server\index.js`" > `"$logOut`" 2> `"$logErr`"`""
  $psi.WorkingDirectory = $root
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardInput = $true
  $psi.EnvironmentVariables['GM_STOP_ON_STDIN_END'] = '1'
  $script:server = [System.Diagnostics.Process]::Start($psi)
  Write-Journal "Serveur démarré (cmd pid $($script:server.Id))"
}
function Stop-Server {
  $script:stopping = $true
  $s = $script:server
  if ($s -and -not $s.HasExited) {
    try { $s.StandardInput.Close() } catch {}
    if (-not $s.WaitForExit(10000)) { & taskkill.exe /PID $s.Id /T /F | Out-Null }
    Write-Journal 'Serveur arrêté'
  }
}
function Wait-Ready {
  foreach ($i in 1..80) {
    Start-Sleep -Milliseconds 500
    if ($script:server.HasExited) { return $false }
    if (Test-Caisse) { return $true }
  }
  return $false
}

Start-Server
if (-not (Wait-Ready)) {
  Stop-Server
  $detail = try { (Get-Content $logErr -Tail 5 -Encoding UTF8 -ErrorAction Stop) -join "`n" } catch { '' }
  [void](Show-Message "La caisse n'a pas pu démarrer.`n`n$detail`n`nJournal : $logErr`nPour voir tous les messages, lancez demarrer.bat." 'Error')
  $mutex.ReleaseMutex()
  exit 1
}

# ---- Icône près de l'horloge ----
$tray = New-Object System.Windows.Forms.NotifyIcon
$ico = Join-Path $root 'public\icons\caisse.ico'
$tray.Icon = if (Test-Path $ico) { New-Object System.Drawing.Icon($ico, [System.Windows.Forms.SystemInformation]::SmallIconSize) } else { [System.Drawing.SystemIcons]::Application }
$tray.Text = 'Caisse : en marche'
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$itemOpen = $menu.Items.Add('Ouvrir la caisse')
$itemOpen.Font = New-Object System.Drawing.Font($itemOpen.Font, [System.Drawing.FontStyle]::Bold)
$itemPhones = $menu.Items.Add('Connecter un téléphone…')
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$itemStop = $menu.Items.Add('Arrêter la caisse')
$tray.ContextMenuStrip = $menu

$script:restarts = @()
$script:windowSeen = $false
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 3000

function Exit-App {
  $timer.Stop()
  $tray.Visible = $false
  Stop-Server
  Close-Window
  [System.Windows.Forms.Application]::Exit()
}
function Confirm-Stop {
  $timer.Stop()
  $r = Show-Message "Arrêter la caisse ?`n`nLes téléphones et tablettes ne pourront plus joindre la caisse jusqu'à son prochain démarrage. Les ventes faites hors ligne sur les téléphones seront envoyées au redémarrage." 'Question' 'YesNo'
  if ($r -eq 'Yes') { Exit-App } else { $timer.Start() }
}

$itemOpen.add_Click({ try { Open-Window } catch { Write-Journal $_ } })
$itemPhones.add_Click({ try { Open-Window '#/parametres?onglet=appareils' } catch { Write-Journal $_ } })
$itemStop.add_Click({ try { Confirm-Stop } catch { Write-Journal $_ } })
$tray.add_MouseClick({ param($s, $e) if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) { try { Open-Window } catch { Write-Journal $_ } } })

$timer.add_Tick({
  try {
    if ($script:stopping) { return }
    # Serveur arrêté tout seul (erreur) : relance, 5 fois maximum en 10 minutes
    if ($script:server.HasExited) {
      $now = Get-Date
      $script:restarts = @($script:restarts | Where-Object { ($now - $_).TotalMinutes -lt 10 }) + $now
      Write-Journal "Le serveur s'est arrêté (code $($script:server.ExitCode))"
      if ($script:restarts.Count -gt 5) {
        $timer.Stop()
        [void](Show-Message "La caisse s'arrête sans cesse. Lancez demarrer.bat pour voir le message d'erreur.`n`nJournal : $logErr" 'Error')
        Exit-App
        return
      }
      Start-Server
      $tray.ShowBalloonTip(5000, 'Caisse relancée', "La caisse s'était arrêtée : elle a été relancée automatiquement.", 'Warning')
      return
    }
    # Fenêtre de la caisse fermée : arrêter aussi le serveur ?
    $open = (Get-WindowProcesses -Principal).Count -gt 0
    if ($open) { $script:windowSeen = $true; return }
    if ($script:windowSeen) {
      $script:windowSeen = $false
      $timer.Stop()
      $r = Show-Message "Vous avez fermé la fenêtre de la caisse.`n`nArrêter aussi la caisse pour les téléphones ?`n`n•  Oui : tout s'arrête.`n•  Non : la caisse continue pour les téléphones. Pour la rouvrir ou l'arrêter : icône « Caisse » près de l'horloge." 'Question' 'YesNo'
      if ($r -eq 'Yes') { Exit-App } else { $timer.Start() }
    }
  } catch { Write-Journal "Surveillance : $_" }
})

# Arrêt de Windows ou fermeture de session : cette icône se ferme, son tuyau vers le serveur aussi,
# et le serveur s'arrête proprement de lui-même (voir GM_STOP_ON_STDIN_END dans server/app.js).
try {
  $tray.Visible = $true
  if (-not $SansFenetre) { Open-Window }
  $tray.ShowBalloonTip(6000, 'Caisse en marche', "Pour rouvrir la caisse : clic sur cette icône. Pour l'arrêter : clic droit › Arrêter la caisse.", 'Info')
  $timer.Start()
  [System.Windows.Forms.Application]::Run()
} finally {
  $tray.Visible = $false
  $tray.Dispose()
  Stop-Server
  try { $mutex.ReleaseMutex() } catch {}
}
