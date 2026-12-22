# Crée l'icône « Caisse » sur le bureau et dans le menu Démarrer : un double-clic démarre la caisse sans fenêtre noire
# et l'ouvre dans sa propre fenêtre (voir caisse-tray.ps1).
#   -AuOuvertureDeSession : démarre aussi la caisse (sans ouvrir la fenêtre) à l'ouverture de session Windows.
#   -Retirer             : supprime les icônes créées par ce script.
#   -Dossier             : dossier où créer l'icône du bureau (tests).
param([switch]$AuOuvertureDeSession, [switch]$Retirer, [string]$Dossier)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$desktop = if ($Dossier) { $Dossier } else { [Environment]::GetFolderPath('Desktop') }   # suit aussi un bureau OneDrive
$startMenu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Caisse.lnk'
$startup = Join-Path ([Environment]::GetFolderPath('Startup')) 'Caisse (démarrage).lnk'
$liens = @((Join-Path $desktop 'Caisse.lnk'), $startMenu, $startup)

if ($Retirer) {
  foreach ($l in $liens) { if (Test-Path $l) { Remove-Item -LiteralPath $l; Write-Host "  Supprimé : $l" } }
  return
}

# ---- Fichier .ico (16 à 256 px) fabriqué à partir du logo de l'application ----
function New-CaisseIco([string]$png, [string]$ico) {
  Add-Type -AssemblyName System.Drawing
  $src = [System.Drawing.Image]::FromFile($png)
  $frames = @()
  try {
    foreach ($s in 16, 20, 24, 32, 40, 48, 64, 256) {
      $bmp = New-Object System.Drawing.Bitmap($s, $s, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'
      $g.PixelOffsetMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
      $g.Clear([System.Drawing.Color]::Transparent)
      $g.DrawImage($src, 0, 0, $s, $s)
      $g.Dispose()
      $ms = New-Object IO.MemoryStream
      if ($s -ge 256) {
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)   # grande taille : PNG (Windows Vista et plus)
      } else {
        # petites tailles : image 32 bits classique (BGRA de bas en haut) + masque vide (la transparence vient de l'alpha)
        $bd = $bmp.LockBits((New-Object System.Drawing.Rectangle(0, 0, $s, $s)), 'ReadOnly', [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $raw = New-Object byte[] ($bd.Stride * $s)
        [Runtime.InteropServices.Marshal]::Copy($bd.Scan0, $raw, 0, $raw.Length)
        $stride = $bd.Stride
        $bmp.UnlockBits($bd)
        $maskStride = [int]([Math]::Ceiling($s / 32.0) * 4)
        $w = New-Object IO.BinaryWriter($ms)
        $w.Write([int]40); $w.Write([int]$s); $w.Write([int]($s * 2)); $w.Write([int16]1); $w.Write([int16]32)
        $w.Write([int]0); $w.Write([int]($s * $s * 4 + $maskStride * $s)); $w.Write([int]0); $w.Write([int]0); $w.Write([int]0); $w.Write([int]0)
        for ($y = $s - 1; $y -ge 0; $y--) { $w.Write($raw, $y * $stride, $s * 4) }
        $w.Write((New-Object byte[] ($maskStride * $s)))
        $w.Flush()
      }
      $frames += , @{ size = $s; data = $ms.ToArray() }
      $bmp.Dispose()
    }
  } finally { $src.Dispose() }
  $out = New-Object IO.MemoryStream
  $w = New-Object IO.BinaryWriter($out)
  $w.Write([int16]0); $w.Write([int16]1); $w.Write([int16]$frames.Count)
  $offset = 6 + 16 * $frames.Count
  foreach ($f in $frames) {
    $dim = if ($f.size -ge 256) { 0 } else { $f.size }
    $w.Write([byte]$dim); $w.Write([byte]$dim); $w.Write([byte]0); $w.Write([byte]0)
    $w.Write([int16]1); $w.Write([int16]32); $w.Write([int]$f.data.Length); $w.Write([int]$offset)
    $offset += $f.data.Length
  }
  foreach ($f in $frames) { $w.Write($f.data) }
  $w.Flush()
  [IO.File]::WriteAllBytes($ico, $out.ToArray())
}

$ico = Join-Path $root 'public\icons\caisse.ico'
if (-not (Test-Path $ico)) { New-CaisseIco (Join-Path $root 'public\icons\icon-512.png') $ico }

# ---- Raccourcis ----
# « conhost --headless » lance le script sans aucune fenêtre (Windows 10 version 1809 et plus, Windows 11).
$conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
$psArgs = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$root\scripts\caisse-tray.ps1`""
$headless = ([Environment]::OSVersion.Version.Build -ge 17763) -and (Test-Path $conhost)
function New-Lien([string]$path, [string]$extra, [string]$desc) {
  $sh = New-Object -ComObject WScript.Shell
  $l = $sh.CreateShortcut($path)
  if ($headless) { $l.TargetPath = $conhost; $l.Arguments = "--headless powershell.exe $psArgs $extra".Trim() }
  else { $l.TargetPath = 'powershell.exe'; $l.Arguments = "$psArgs $extra".Trim() }
  $l.WorkingDirectory = $root
  $l.IconLocation = "$ico,0"
  $l.Description = $desc
  $l.WindowStyle = 7   # réduite : rien ne s'affiche même sans « headless »
  $l.Save()
  Write-Host "  Créé : $path"
}

New-Lien (Join-Path $desktop 'Caisse.lnk') '' 'Démarrer et ouvrir la caisse'
if (-not $Dossier) { New-Lien $startMenu '' 'Démarrer et ouvrir la caisse' }
if ($AuOuvertureDeSession) { New-Lien $startup '-SansFenetre' 'Démarrer la caisse avec Windows (sans ouvrir la fenêtre)' }
elseif (-not $Dossier -and (Test-Path $startup)) { Remove-Item -LiteralPath $startup; Write-Host "  Démarrage à l'ouverture de session retiré." }

Write-Host ''
Write-Host '  Double-cliquez sur l''icône « Caisse » du bureau pour démarrer la caisse.'
Write-Host '  Pour l''arrêter : clic droit sur l''icône « Caisse » près de l''horloge › Arrêter la caisse.'
