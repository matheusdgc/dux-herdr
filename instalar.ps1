# Instala o Goat Herdr (o time de agentes do Herdr: mods, scripts e templates) nesta máquina.
# Vem do repositório matheusdgc/goat-herdr: git clone, depois este script.
# Rode com o Herdr FECHADO:  powershell -ExecutionPolicy Bypass -File .\instalar.ps1
# Tudo o que for substituído vai antes para ~\herdr-backup-<data>.
# No fim abre o menu de configuração (configurar.ps1): telas, painel, agentes, modelos e APIs.
#   -SemPerguntas  instala com o padrão, sem o menu    -Respostas <arquivo>  responde o menu por arquivo
param([switch]$SemPerguntas, [string]$Respostas)
$ErrorActionPreference = "Stop"
$src = $PSScriptRoot
$bin = Join-Path $HOME ".local\bin"
$core = Join-Path $env:APPDATA "herdr-core"
$app = Join-Path $HOME ".config\herdr-app"
$backup = Join-Path $HOME ("herdr-backup-" + (Get-Date -Format "yyyyMMdd-HHmm"))

Write-Host "1/5 Conferindo o que precisa estar instalado"
$faltam = @()
foreach ($cmd in "herdr-app", "hc", "python", "claude") {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { $faltam += $cmd }
}
if (-not (Test-Path "C:\Program Files\Git\bin\bash.exe")) { $faltam += "Git for Windows (C:\Program Files\Git)" }
if ($faltam.Count) {
  Write-Host "   Falta instalar: $($faltam -join ', '). Instale e rode de novo." -ForegroundColor Red
  exit 1
}
foreach ($cmd in "opencode", "agy", "skillshare") {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    Write-Host "   Aviso: '$cmd' não encontrado. A orquestração funciona, mas sem esse agente ou painel." -ForegroundColor Yellow
  }
}
if (Get-Process herdr-app -ErrorAction SilentlyContinue) {
  Write-Host "   Feche o Herdr (todas as janelas) e rode de novo." -ForegroundColor Red
  exit 1
}

Write-Host "2/5 Guardando o que vai ser substituído em $backup"
$alvos = @(
  @{ de = "bin"; para = $bin },
  @{ de = "herdr-core\templates"; para = (Join-Path $core "templates") },
  @{ de = "herdr-core\roles"; para = (Join-Path $core "roles") },
  @{ de = "herdr-core\prompts"; para = (Join-Path $core "prompts") },
  @{ de = "herdr-app\mods\orquestracao"; para = (Join-Path $app "mods\orquestracao") },
  @{ de = "herdr-app\mods\orquestracao-canvas"; para = (Join-Path $app "mods\orquestracao-canvas") },
  @{ de = "herdr-app\mods\goat-abas"; para = (Join-Path $app "mods\goat-abas") },
  @{ de = "herdr-app\mods\goat-chrome"; para = (Join-Path $app "mods\goat-chrome") }
)
New-Item -ItemType Directory -Force $backup | Out-Null
foreach ($a in $alvos) {
  if (Test-Path $a.para) { Copy-Item $a.para (Join-Path $backup ($a.de -replace '\\', '_')) -Recurse -Force }
}
$layoutFiles = Get-ChildItem (Join-Path $src "herdr-app\layouts\*.json") | ForEach-Object { Join-Path $app "layouts\$($_.Name)" }
foreach ($f in @((Join-Path $core "config.toml"), (Join-Path $app "shared.json")) + $layoutFiles) {
  if (Test-Path $f) { Copy-Item $f $backup -Force }
}

Write-Host "3/5 Copiando scripts, templates, papéis, mods e layouts"
foreach ($a in $alvos) {
  New-Item -ItemType Directory -Force $a.para | Out-Null
  Copy-Item (Join-Path $src "$($a.de)\*") $a.para -Recurse -Force
}
Copy-Item (Join-Path $src "herdr-core\config.toml") (Join-Path $core "config.toml") -Force
New-Item -ItemType Directory -Force (Join-Path $app "layouts") | Out-Null
Copy-Item (Join-Path $src "herdr-app\layouts\*.json") (Join-Path $app "layouts") -Force   # orquestra, tela-unica, trabalho

Write-Host "4/5 Preferências do painel e PATH"
$prefs = Join-Path $src "herdr-app\prefs.json"
$shared = Join-Path $app "shared.json"
python -c "import json,os,sys; s,p=sys.argv[1],sys.argv[2]; d=json.load(open(s,encoding='utf-8')) if os.path.exists(s) else {}; d['orquestracao.prefs']=json.load(open(p,encoding='utf-8')); json.dump(d,open(s,'w',encoding='utf-8'),ensure_ascii=False,indent=2)" $shared $prefs
$path = [Environment]::GetEnvironmentVariable("Path", "User")
if (-not (($path -split ';') -contains $bin)) {
  [Environment]::SetEnvironmentVariable("Path", ($path.TrimEnd(';') + ";" + $bin), "User")
  Write-Host "   $bin entrou no PATH do usuário (vale para terminais abertos depois daqui)."
}

# A linha de status do Claude Code passa ao painel o % do limite do plano (herdr-statusline).
python (Join-Path $bin "herdr-statusline") --instalar (Join-Path (Split-Path (Split-Path $bin -Parent) -Parent) ".claude\settings.json")
if (Get-Command agy -ErrorAction SilentlyContinue) {   # o Antigravity passa a cota da semana pela linha de status dele
  python (Join-Path $bin "herdr-statusline") --instalar-agy (Join-Path (Split-Path (Split-Path $bin -Parent) -Parent) ".gemini\antigravity-cli\settings.json")
}

Write-Host "5/5 Conferindo"
& "C:\Program Files\Git\bin\bash.exe" -lc "export PATH=`"`$HOME/.local/bin:`$PATH`"; herdr-delegate --self-test >/dev/null && echo '   herdr-delegate ok'; python `$HOME/.local/bin/herdr-runs --self-test >/dev/null && echo '   herdr-runs ok'; python `$HOME/.local/bin/herdr-watch --self-test >/dev/null && echo '   herdr-watch ok'; python `$HOME/.local/bin/herdr-ctos --self-test >/dev/null && echo '   herdr-ctos ok'; python `$HOME/.local/bin/herdr-models --self-test >/dev/null && echo '   herdr-models ok'; python `$HOME/.local/bin/herdr-uso --self-test >/dev/null && echo '   herdr-uso ok'"
$menu = @{ Core = $core; App = $app; Bin = $bin }
if ($Respostas) { & (Join-Path $src "configurar.ps1") -Respostas $Respostas @menu }
elseif (-not $SemPerguntas) { & (Join-Path $src "configurar.ps1") @menu }
Write-Host ""
if ($SemPerguntas) {
  Write-Host "Goat Herdr instalado. Abra o Herdr e escolha as telas em exibir → Telas (ou rode configurar.ps1)." -ForegroundColor Green
} else {
  Write-Host "Goat Herdr instalado. Abra o Herdr." -ForegroundColor Green
}
if (-not (Test-Path (Join-Path $app "mods\skillshare"))) {
  Write-Host "O layout orquestra tem o painel skillshare: instale o mod dele (veja o README)." -ForegroundColor Yellow
}
Write-Host "Para desfazer: copie de volta o que está em $backup."
