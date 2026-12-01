# herdr-telas: arruma o Herdr para o jeito de usar as telas.
#   unica       uma tela: tudo numa janela (layout tela-unica).
#   horizontal  duas telas lado a lado: terminais na principal (layout trabalho) e, na outra,
#               uma segunda janela do Herdr com o painel da orquestração e o canvas lado a lado.
#   vertical    uma tela vertical e uma horizontal: terminais na horizontal e, na vertical,
#               o painel em cima e o canvas embaixo.
# A segunda janela é outra instância do Herdr com a pasta ~/.config/herdr-app-tela2, ligada ao
# mesmo hc (vê os mesmos terminais). Os mods da orquestração são os mesmos (junção de pasta).
# Uso: powershell -ExecutionPolicy Bypass -File herdr-telas.ps1 unica|horizontal|vertical
param([Parameter(Mandatory)][ValidateSet("unica", "horizontal", "vertical")][string]$Modo)
$ErrorActionPreference = "Stop"
$main = Join-Path $HOME ".config\herdr-app"
$tela2 = Join-Path $HOME ".config\herdr-app-tela2"

function Invoke-Herdr([string]$appHome, [string[]]$arguments) {
  $old = $env:HERDR_APP_HOME
  try { $env:HERDR_APP_HOME = $appHome; & herdr-app @arguments 2>$null | Out-Null; return $LASTEXITCODE -eq 0 }
  finally { $env:HERDR_APP_HOME = $old }
}
function Test-Running([string]$appHome) { return (Invoke-Herdr $appHome @("status")) }
# JSON without BOM (Windows PowerShell's utf8 adds one).
function Write-Json($object, [string]$path) {
  [IO.File]::WriteAllText($path, ($object | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding $false))
}

if ($Modo -eq "unica") {
  Invoke-Herdr $main @("do", "layout.switch", '{"name":"tela-unica"}') | Out-Null
  if (Test-Path $tela2) { Invoke-Herdr $tela2 @("do", "window.close") | Out-Null }
  Write-Host "Uma tela: layout tela-unica. A segunda janela, se estava aberta, foi fechada."
  exit 0
}

# The second screen: for "vertical", the one taller than wide; otherwise any screen but the main one.
Add-Type -AssemblyName System.Windows.Forms
$screens = [System.Windows.Forms.Screen]::AllScreens
$others = @($screens | Where-Object { -not $_.Primary })
$target = if ($Modo -eq "vertical") { $others | Where-Object { $_.Bounds.Height -gt $_.Bounds.Width } | Select-Object -First 1 } else { $null }
if (-not $target) { $target = $others | Select-Object -First 1 }
if (-not $target) {
  Write-Host "Só uma tela ligada: a segunda janela abre por cima da principal. Arraste-a para a outra tela quando ligar." -ForegroundColor Yellow
  $target = $screens[0]
}

# The second home: our mods by junction (one copy, edits reach both windows), its own layouts.
New-Item -ItemType Directory -Force (Join-Path $tela2 "mods"), (Join-Path $tela2 "layouts") | Out-Null
foreach ($m in "orquestracao", "orquestracao-canvas") {
  $link = Join-Path $tela2 "mods\$m"
  if (-not (Test-Path $link)) { New-Item -ItemType Junction -Path $link -Target (Join-Path $main "mods\$m") | Out-Null }
}
$block = { param($id, $mod, $size) $b = @{ id = $id; type = "block"; content = @{ mod = $mod } }; if ($size) { $b.size = $size }; $b }
$layouts = @{
  "tela2-horizontal" = @{ id = "root"; type = "row"; background = "canvas"; divider = @{ width = 1; color = "border" }
    children = @((& $block "orquestracao-panel" "orquestracao" @{ px = 460 }), (& $block "canvas" "orquestracao-canvas" $null)) }
  "tela2-vertical"   = @{ id = "root"; type = "column"; background = "canvas"; divider = @{ width = 1; color = "border" }
    children = @((& $block "orquestracao-panel" "orquestracao" @{ weight = 3 }), (& $block "canvas" "orquestracao-canvas" @{ weight = 2 })) }
}
foreach ($name in $layouts.Keys) {
  Write-Json $layouts[$name] (Join-Path $tela2 "layouts\$name.json")
}
$layout = "tela2-$Modo"
# Same look and the same Exibir preferences as the main window.
$settings = Join-Path $main "settings.json"
if ((Test-Path $settings) -and -not (Test-Path (Join-Path $tela2 "settings.json"))) { Copy-Item $settings $tela2 }
# seen.json: what the main window already showed (welcome, update notes), so the second one skips it.
$seen = Join-Path $main "seen.json"
if ((Test-Path $seen) -and -not (Test-Path (Join-Path $tela2 "seen.json"))) { Copy-Item $seen $tela2 }
python -c "import json,os,sys; m,t,l=sys.argv[1:]; d=json.load(open(m,encoding='utf-8')) if os.path.exists(m) else {}; o=json.load(open(t,encoding='utf-8')) if os.path.exists(t) else {}; o['orquestracao.prefs']=d.get('orquestracao.prefs') or o.get('orquestracao.prefs'); o['layout']=l; json.dump(o,open(t,'w',encoding='utf-8'),ensure_ascii=False,indent=2)" `
  (Join-Path $main "shared.json") (Join-Path $tela2 "shared.json") $layout

# The main window: terminals only (the orchestration moves to the other screen).
Invoke-Herdr $main @("do", "layout.switch", '{"name":"trabalho"}') | Out-Null

if (Test-Running $tela2) {
  Invoke-Herdr $tela2 @("do", "layout.switch", "{`"name`":`"$layout`"}") | Out-Null
} else {
  # Opens maximized on the target screen.
  $b = $target.WorkingArea
  Write-Json @{ state = "maximized"; bounds = @(($b.X + 40), ($b.Y + 40), [Math]::Max(800, $b.Width - 80), [Math]::Max(600, $b.Height - 80)) } (Join-Path $tela2 "window.json")
  $old = $env:HERDR_APP_HOME
  $env:HERDR_APP_HOME = $tela2
  Start-Process herdr-app
  $env:HERDR_APP_HOME = $old
}
Write-Host "Duas telas ($Modo): terminais na principal (layout trabalho); orquestração na outra tela ($($target.DeviceName), layout $layout)."
