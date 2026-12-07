# Configura o Goat Herdr do seu jeito: telas, aparência do painel, agentes, modelos de qualquer
# provedor (OpenRouter, OpenAI, Anthropic, Google, Groq, Ollama...) e a ordem dos modelos nos papéis.
# O instalar.ps1 chama este menu na primeira instalação; rode de novo quando quiser mudar:
#   powershell -ExecutionPolicy Bypass -File .\configurar.ps1
# Sem perguntas, com as respostas num arquivo (veja respostas-exemplo.json):
#   powershell -ExecutionPolicy Bypass -File .\configurar.ps1 -Respostas .\minhas-respostas.json
# Chaves de API nunca passam por aqui: o login de cada provedor abre no próprio OpenCode.
param(
  [string]$Respostas,
  [string]$Core = (Join-Path $env:APPDATA "herdr-core"),
  [string]$App = (Join-Path $HOME ".config\herdr-app"),
  [string]$Bin = (Join-Path $HOME ".local\bin")
)
$ErrorActionPreference = "Stop"
# Herdr rewrites shared.json while it runs: the panel look and the layout only stick with it closed.
if ($App -eq (Join-Path $HOME ".config\herdr-app") -and (Get-Process herdr-app -ErrorAction SilentlyContinue)) {
  Write-Host "Feche o Herdr (todas as janelas) e rode de novo." -ForegroundColor Red
  exit 1
}

$TELAS = [ordered]@{
  "unica"             = @("Uma tela: Visão geral", "terminais e o painel do Goat Herdr", "tela-unica")
  "unica-foco"        = @("Uma tela: Foco", "terminais largos; painel recolhido com o contador de espera", "tela-unica-foco")
  "vertical-unica"    = @("Uma tela vertical: Tudo numa coluna", "abas, terminais, painel e, embaixo, espaços e agentes", "tela-vertical")
  "horizontal"        = @("Duas telas lado a lado: Acompanhar", "na 2ª tela, painel e canvas", "trabalho")
  "horizontal-canvas" = @("Duas telas lado a lado: Canvas em foco", "na 2ª tela, Esperando você e o canvas grande", "trabalho-foco")
  "vertical"          = @("Vertical + horizontal: Acompanhar", "na vertical, painel em cima e canvas embaixo", "trabalho")
  "vertical-lista"    = @("Vertical + horizontal: Lista", "na vertical, o painel inteiro", "trabalho-foco")
}
# Providers OpenCode logs in to ("opencode auth login"); Ollama runs locally, without a key.
$PROVEDORES = @(
  @("openrouter", "OpenRouter (centenas de modelos com uma chave)"), @("openai", "OpenAI (GPT)"),
  @("anthropic", "Anthropic API (Claude por chave)"), @("google", "Google (Gemini por chave)"),
  @("groq", "Groq"), @("mistral", "Mistral"), @("xai", "xAI (Grok)"), @("deepseek", "DeepSeek API"),
  @("ollama", "Ollama (modelos locais, sem chave)"), @("opencode", "OpenCode Zen (os modelos da conta OpenCode)")
)

function Read-Choice([string]$title, [string[]]$options, [int]$default = 1) {
  Write-Host ""; Write-Host $title -ForegroundColor Cyan
  for ($i = 0; $i -lt $options.Count; $i++) { Write-Host ("  {0}. {1}" -f ($i + 1), $options[$i]) }
  while ($true) {
    $r = Read-Host "Escolha (Enter = $default)"
    if (-not $r) { return $default }
    $n = 0
    if ([int]::TryParse($r, [ref]$n) -and $n -ge 1 -and $n -le $options.Count) { return $n }
    Write-Host "  Digite um número de 1 a $($options.Count)." -ForegroundColor Yellow
  }
}
function Read-YesNo([string]$question, [bool]$default = $true) {
  $hint = if ($default) { "S/n" } else { "s/N" }
  $r = Read-Host "$question ($hint)"
  if (-not $r) { return $default }
  return $r -match '^[sSyY]'
}
function Read-Text([string]$question, [string]$default = "") {
  $r = Read-Host ($(if ($default) { "$question (Enter = $default)" } else { $question }))
  if (-not $r) { return $default }
  return $r.Trim()
}
function Write-JsonFile($object, [string]$path) {
  [IO.File]::WriteAllText($path, ($object | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding $false))
}

# ---------- The questions (or the answers file) ----------

if ($Respostas) {
  $a = Get-Content -Raw -Encoding UTF8 $Respostas | ConvertFrom-Json
  $ans = @{ telas = $a.telas; texto = $a.texto; densidade = $a.densidade; paleta = $a.paleta; agentes = @($a.agentes)
    modelos = @($a.modelos | Where-Object { $_ }); cadeias = $a.cadeias; ordem = @($a.ordem | Where-Object { $_ }) }
} else {
  Write-Host "Configurar o Goat Herdr" -ForegroundColor Green
  Write-Host "Responda com o número da opção. Enter aceita o padrão."
  $ans = @{ modelos = @() }

  $keys = @($TELAS.Keys)
  $n = Read-Choice "1. Como você usa as telas?" ($keys | ForEach-Object { "$($TELAS[$_][0]): $($TELAS[$_][1])" }) 1
  $ans.telas = $keys[$n - 1]

  $ans.texto = @(0.9, 1, 1.15)[(Read-Choice "2. Tamanho do texto no painel e no canvas" @("Pequeno", "Médio", "Grande") 2) - 1]
  $ans.densidade = @("compact", "comfy")[(Read-Choice "3. Densidade do painel" @("Compacta: mais coisas na tela", "Confortável: mostra a prévia da tela de quem trabalha") 2) - 1]
  $ans.paleta = @("herdr", "vivid", "calm")[(Read-Choice "4. Cores de estado (trabalhando, esperando você, entregou)" @("As do tema do Herdr", "Vivas", "Discretas") 1) - 1]

  Write-Host ""; Write-Host "5. Agentes que você usa" -ForegroundColor Cyan
  $ans.agentes = @("claude")
  Write-Host "  Claude Code: o CTO usa sempre."
  foreach ($ag in @(@("codex", "codex", "Codex (ChatGPT)"), @("antigravity", "agy", "Antigravity (Gemini)"), @("deepseek", "opencode", "OpenCode com DeepSeek grátis"))) {
    if (Get-Command $ag[1] -ErrorAction SilentlyContinue) {
      if (Read-YesNo "  Usar $($ag[2])?" $true) { $ans.agentes += $ag[0] }
    } else { Write-Host "  $($ag[2]): '$($ag[1])' não está instalado, fica de fora." -ForegroundColor DarkGray }
  }

  if (Get-Command opencode -ErrorAction SilentlyContinue) {
    Write-Host ""
    Write-Host "6. Modelos de outros provedores (pelo OpenCode)" -ForegroundColor Cyan
    Write-Host "  Cada modelo vira um agente que os papéis podem usar. A chave da API você digita no próprio OpenCode."
    while (Read-YesNo "  Adicionar um modelo de algum provedor?" ($ans.modelos.Count -eq 0)) {
      $p = Read-Choice "  Provedor" ($PROVEDORES | ForEach-Object { $_[1] }) 1
      $prov = $PROVEDORES[$p - 1][0]
      if ($prov -notin @("ollama", "opencode") -and (Read-YesNo "  Fazer o login em $prov agora? (abre o opencode auth login; escolha o provedor e cole a chave lá)" $true)) {
        & opencode auth login
      }
      # "opencode models" lists every provider it can reach; a provider without login is not there.
      $list = @(& opencode models 2>$null | Where-Object { $_ -like "$prov/*" } | Select-Object -First 40)
      if ($list.Count) { Write-Host "  Alguns modelos de ${prov}:"; $list | ForEach-Object { Write-Host "    $_" } }
      else { Write-Host "  O OpenCode não listou modelos de $prov (falta o login?). Digite mesmo assim, se souber o nome." -ForegroundColor Yellow }
      $model = Read-Text "  Modelo (provedor/modelo, ex.: openrouter/qwen/qwen3-coder)"
      if (-not $model) { continue }
      $suggest = (($model -split '/')[-1] -replace '[^a-z0-9]', '').ToLower()
      if ($suggest -notmatch '^[a-z]') { $suggest = "m$suggest" }
      if ($suggest.Length -gt 11) { $suggest = $suggest.Substring(0, 11) }
      $nome = Read-Text "  Nome curto (2 a 11 letras minúsculas ou números)" $suggest
      $label = Read-Text "  Nome na tela (Enter = automático)"
      $ans.modelos += @{ nome = $nome; modelo = $model; label = $label }
    }
  }
  if (Read-YesNo "  Usar outro programa de agente (Gemini CLI, Aider...)?" $false) {
    do {
      $nome = Read-Text "  Nome curto (ex.: aider)"
      $cmd = Read-Text "  Comando que abre o agente (ex.: aider --no-auto-commits)"
      if ($nome -and $cmd) { $ans.modelos += @{ nome = $nome; comando = $cmd; label = (Read-Text "  Nome na tela" $nome) } }
    } while (Read-YesNo "  Outro programa?" $false)
  }

  $avail = @("claude-dev") + @($ans.agentes | Where-Object { $_ -ne "claude" } | ForEach-Object { "$_-dev" }) + @($ans.modelos | ForEach-Object { "$($_.nome)-dev" })
  $c = Read-Choice "7. Qual modelo cada papel usa" @(
    "Manter as cadeias do Goat Herdr, tirando o que você não usa (recomendado)",
    "Usar a minha ordem de preferência em todos os papéis") 1
  $ans.cadeias = @("padrao", "ordem")[$c - 1]
  if ($ans.cadeias -eq "ordem") {
    Write-Host "  Modelos disponíveis:"
    for ($i = 0; $i -lt $avail.Count; $i++) { Write-Host ("    {0}. {1}" -f ($i + 1), $avail[$i]) }
    $order = Read-Text "  Ordem de preferência, separada por vírgula (o próximo assume quando um fica sem limite)" (((1..$avail.Count) -join ","))
    $ans.ordem = @($order -split '[,; ]+' | Where-Object { $_ -match '^\d+$' -and [int]$_ -ge 1 -and [int]$_ -le $avail.Count } | ForEach-Object { $avail[[int]$_ - 1] })
  }

  Write-Host ""; Write-Host "Resumo" -ForegroundColor Cyan
  Write-Host "  Telas: $($TELAS[$ans.telas][0])"
  Write-Host "  Painel: texto $($ans.texto), densidade $($ans.densidade), cores $($ans.paleta)"
  Write-Host "  Agentes: $($ans.agentes -join ', ')"
  if ($ans.modelos.Count) { Write-Host "  Modelos: $(($ans.modelos | ForEach-Object { "$($_.nome) ($(if ($_.comando) { $_.comando } else { $_.modelo }))" }) -join ', ')" }
  Write-Host "  Cadeias: $(if ($ans.cadeias -eq 'ordem') { $ans.ordem -join ' > ' } else { 'as do Goat Herdr' })"
  if (-not (Read-YesNo "Aplicar?" $true)) { Write-Host "Nada mudou."; exit 0 }
}

# ---------- Apply ----------

New-Item -ItemType Directory -Force $Core, $App | Out-Null
$env:HERDR_CORE_DIR = $Core
$models = Join-Path $Bin "herdr-models"

# Models: everything from the answers, nothing else (a reconfiguration replaces the list).
$regFile = Join-Path $Core "models.json"
if (Test-Path $regFile) { Remove-Item $regFile }
foreach ($m in $ans.modelos) {
  $pyArgs = @($models, "add", $m.nome)
  if ($m.comando) { $pyArgs += @("--comando", $m.comando) } else { $pyArgs += $m.modelo }
  if ($m.label) { $pyArgs += @("--label", $m.label) }
  & python @pyArgs
  if ($LASTEXITCODE -ne 0) { Write-Host "  Modelo $($m.nome) não entrou (veja a mensagem acima)." -ForegroundColor Yellow }
}
& python $models sync | Out-Null

# Chains: each role keeps only the templates in use; with "ordem", every role gets the person's order.
$enabled = @("claude-dev") + @($ans.agentes | Where-Object { $_ -ne "claude" } | ForEach-Object { "$_-dev" })
if ($ans.agentes -contains "deepseek") { $enabled += "deepseek-pro-dev" }
$reg = if (Test-Path $regFile) { (Get-Content -Raw -Encoding UTF8 $regFile | ConvertFrom-Json).models } else { $null }
if ($reg) { $enabled += @($reg.PSObject.Properties.Name | ForEach-Object { "$_-dev" }) }
foreach ($f in Get-ChildItem (Join-Path $Core "roles\*.md") | Where-Object { $_.BaseName -ne "workflows" }) {
  $text = [IO.File]::ReadAllText($f.FullName)
  $m = [regex]::Match($text, '(?m)^chain:[ \t]*(.*?)[ \t]*$')
  if (-not $m.Success) { continue }
  $chain = if ($ans.cadeias -eq "ordem" -and $ans.ordem.Count) { @($ans.ordem) } else { @($m.Groups[1].Value -split '\s+') }
  $chain = @($chain | Where-Object { $_ -and $enabled -contains $_ } | Select-Object -Unique)
  if (-not $chain.Count) { $chain = @("claude-dev") }
  $text = $text.Substring(0, $m.Index) + "chain: $($chain -join ' ')" + $text.Substring($m.Index + $m.Length)
  [IO.File]::WriteAllText($f.FullName, $text, (New-Object Text.UTF8Encoding $false))
}

# Panel look and the main window's layout (Herdr reads both from shared.json).
$shared = Join-Path $App "shared.json"
$s = if (Test-Path $shared) { Get-Content -Raw -Encoding UTF8 $shared | ConvertFrom-Json } else { [pscustomobject]@{} }
$prefs = $s."orquestracao.prefs"
if (-not $prefs) { $prefs = [pscustomobject]@{} }
foreach ($kv in @(@("text", [double]$ans.texto), @("density", $ans.densidade), @("palette", $ans.paleta))) {
  if ($null -ne $kv[1] -and "$($kv[1])") { $prefs | Add-Member -Force -NotePropertyName $kv[0] -NotePropertyValue $kv[1] }
}
$s | Add-Member -Force -NotePropertyName "orquestracao.prefs" -NotePropertyValue $prefs
if ($TELAS.Contains([string]$ans.telas)) { $s | Add-Member -Force -NotePropertyName "layout" -NotePropertyValue $TELAS[$ans.telas][2] }
Write-JsonFile $s $shared

# The answers, to start from them next time.
Write-JsonFile $ans (Join-Path $Core "goat-herdr.json")

Write-Host ""
Write-Host "Goat Herdr configurado." -ForegroundColor Green
if ($ans.telas -in @("horizontal", "horizontal-canvas", "vertical", "vertical-lista")) {
  Write-Host "Com o Herdr aberto, abra a segunda tela em exibir → Telas → $($TELAS[$ans.telas][0])."
}
if ($ans.modelos | Where-Object { -not $_.comando }) {
  Write-Host "Modelos por chave: se ainda não fez o login de algum provedor, rode: opencode auth login"
}
