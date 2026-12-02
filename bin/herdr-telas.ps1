# herdr-telas: arruma o Herdr para o jeito de usar as telas. Duas opções por organização:
#   unica              Uma tela, Visão geral: terminais e o painel da orquestração (layout tela-unica).
#   unica-foco         Uma tela, Foco: terminais largos; o painel fica recolhido e o botão Goat Herdr da barra de
#                      abas mostra quantos esperam você (layout tela-unica-foco).
#   vertical-unica     Uma tela vertical, Tudo numa coluna: abas em cima, terminais, o painel da
#                      orquestração e, embaixo, espaços e agentes lado a lado (layout tela-vertical).
#   horizontal         Duas telas lado a lado, Acompanhar: terminais na principal (trabalho) e, na outra,
#                      o painel e o canvas lado a lado.
#   horizontal-canvas  Duas telas lado a lado, Canvas em foco: só terminais na principal (trabalho-foco,
#                      sem barra lateral) e, na outra, "Esperando você" no topo e o canvas grande.
#   vertical           Vertical + horizontal, Acompanhar: terminais na horizontal (trabalho) e, na
#                      vertical, o painel em cima e o canvas embaixo.
#   vertical-lista     Vertical + horizontal, Lista: só terminais na horizontal (trabalho-foco) e, na
#                      vertical, o painel inteiro de cima a baixo (o canvas abre pelo botão dele).
# A segunda janela é outra instância do Herdr com a pasta ~/.config/herdr-app-tela2, ligada ao
# mesmo hc (vê os mesmos terminais). Os mods da orquestração são os mesmos (junção de pasta).
# Uso: powershell -ExecutionPolicy Bypass -File herdr-telas.ps1 <opção>
param([Parameter(Mandatory)][ValidateSet("unica", "unica-foco", "vertical-unica", "horizontal", "horizontal-canvas", "vertical", "vertical-lista")][string]$Modo)
$ErrorActionPreference = "Stop"
$main = Join-Path $HOME ".config\herdr-app"
$tela2 = Join-Path $HOME ".config\herdr-app-tela2"

$presets = @{
  "unica"             = @{ main = "tela-unica" }
  "unica-foco"        = @{ main = "tela-unica-foco" }
  "vertical-unica"    = @{ main = "tela-vertical" }
  "horizontal"        = @{ main = "trabalho"; tela2 = "tela2-horizontal" }
  "horizontal-canvas" = @{ main = "trabalho-foco"; tela2 = "tela2-horizontal-canvas" }
  "vertical"          = @{ main = "trabalho"; tela2 = "tela2-vertical"; vertical = $true }
  "vertical-lista"    = @{ main = "trabalho-foco"; tela2 = "tela2-vertical-lista"; vertical = $true }
}
$preset = $presets[$Modo]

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

# Flags, not JSON: Windows PowerShell 5.1 drops the inner quotes ({name:x}) and herdr-app refuses it.
Invoke-Herdr $main @("do", "layout.switch", "--name", $preset.main) | Out-Null

if (-not $preset.tela2) {
  if (Test-Path $tela2) { Invoke-Herdr $tela2 @("do", "window.close") | Out-Null }
  Write-Host "Uma tela: layout $($preset.main). A segunda janela, se estava aberta, foi fechada."
  exit 0
}

# The second screen: for the vertical options, the one taller than wide; otherwise any but the main one.
Add-Type -AssemblyName System.Windows.Forms
$screens = [System.Windows.Forms.Screen]::AllScreens
$others = @($screens | Where-Object { -not $_.Primary })
$target = if ($preset.vertical) { $others | Where-Object { $_.Bounds.Height -gt $_.Bounds.Width } | Select-Object -First 1 } else { $null }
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
function New-Block($id, $mod, $size, $props) {
  $b = @{ id = $id; type = "block"; content = @{ mod = $mod } }
  if ($size) { $b.size = $size }
  if ($props) { $b.content.props = $props }
  return $b
}
function New-Root($type, $children) {
  return @{ id = "root"; type = $type; background = "canvas"; divider = @{ width = 1; color = "border" }; children = $children }
}
$layouts = @{
  "tela2-horizontal"        = New-Root "row" @(
    (New-Block "orquestracao-panel" "orquestracao" @{ px = 460 } $null),
    (New-Block "canvas" "orquestracao-canvas" $null $null))
  "tela2-horizontal-canvas" = New-Root "column" @(
    (New-Block "esperando" "orquestracao" @{ px = 44 } @{ view = "waiting"; autosize = "esperando" }),
    (New-Block "canvas" "orquestracao-canvas" $null $null))
  "tela2-vertical"          = New-Root "column" @(
    (New-Block "esperando" "orquestracao" @{ px = 44 } @{ view = "waiting"; autosize = "esperando" }),
    (New-Block "canvas" "orquestracao-canvas" @{ weight = 3 } $null),
    (New-Block "orquestracao-panel" "orquestracao" @{ weight = 2 } @{ view = "tree" }))
  "tela2-vertical-lista"    = New-Root "column" @(
    (New-Block "orquestracao-panel" "orquestracao" $null $null))
}
foreach ($name in $layouts.Keys) { Write-Json $layouts[$name] (Join-Path $tela2 "layouts\$name.json") }

# Same look and the same Exibir preferences as the main window; skip what the main one already showed.
foreach ($f in "settings.json", "seen.json") {
  $src = Join-Path $main $f
  if ((Test-Path $src) -and -not (Test-Path (Join-Path $tela2 $f))) { Copy-Item $src $tela2 }
}
python -c "import json,os,sys; m,t,l=sys.argv[1:]; d=json.load(open(m,encoding='utf-8')) if os.path.exists(m) else {}; o=json.load(open(t,encoding='utf-8')) if os.path.exists(t) else {}; o['orquestracao.prefs']=d.get('orquestracao.prefs') or o.get('orquestracao.prefs'); o['layout']=l; json.dump(o,open(t,'w',encoding='utf-8'),ensure_ascii=False,indent=2)" `
  (Join-Path $main "shared.json") (Join-Path $tela2 "shared.json") $preset.tela2

if (Test-Running $tela2) {
  Invoke-Herdr $tela2 @("do", "layout.switch", "--name", $preset.tela2) | Out-Null
} else {
  # Opens maximized on the target screen.
  $b = $target.WorkingArea
  Write-Json @{ state = "maximized"; bounds = @(($b.X + 40), ($b.Y + 40), [Math]::Max(800, $b.Width - 80), [Math]::Max(600, $b.Height - 80)) } (Join-Path $tela2 "window.json")
  $old = $env:HERDR_APP_HOME
  $env:HERDR_APP_HOME = $tela2
  Start-Process herdr-app
  $env:HERDR_APP_HOME = $old
}
Write-Host "Duas telas ($Modo): principal com o layout $($preset.main); na outra tela ($($target.DeviceName)), $($preset.tela2)."
