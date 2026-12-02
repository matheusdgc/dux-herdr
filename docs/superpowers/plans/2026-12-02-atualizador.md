# Atualizador do Goat Herdr: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um botão no painel do Herdr que atualiza o Goat Herdr a partir do clone do repositório, sem fechar o Herdr e sem trocar o que a pessoa configurou ou editou.

**Architecture:** o script Python `bin/herdr-atualizar` faz instalação e atualização:
- um manifesto com o hash de cada arquivo instalado decide o que pode ser substituído;
- tudo é preparado numa pasta temporária e só então trocado, com backup e restauração;
- o `instalar.ps1` passa a chamar esse script;
- o painel (`orquestracao/main.js`) só verifica, mostra o aviso e abre uma aba que roda o script.

**Tech Stack:** Python 3 (biblioteca padrão), Git, PowerShell 5.1, Git Bash, mod JS do Herdr (gpui-kit).

**Spec:** `docs/superpowers/specs/2026-12-02-atualizador-design.md`

## Global Constraints
- **Mensagens:** em português, curtas, no tom dos outros scripts (`herdr-uso`, `herdr-delegate`).
- **Dependências:** nenhuma nova. Só a biblioteca padrão do Python e o `git`.
- **Testes:** cada script testa a si mesmo com `--self-test`, imprime `ok` e sai com 0, como `herdr-uso`. Os testes rodam em pastas temporárias e nunca tocam a instalação real.
- **Destinos:**

  | Origem no clone | Destino |
  |---|---|
  | `bin/*` | `~/.local/bin` |
  | `herdr-core/{templates,roles,prompts}` e `herdr-core/config.toml` | `%APPDATA%\herdr-core` |
  | `herdr-app/mods/{orquestracao,orquestracao-canvas,goat-abas,goat-chrome}` | `~/.config/herdr-app/mods` |
  | `herdr-app/layouts/*.json` | `~/.config/herdr-app/layouts` |

- **Manifesto:** `%APPDATA%\herdr-core\goat-herdr-instalacao.json` = `{"clone": str, "commit": str, "arquivos": {"<destino absoluto>": "<sha256>"}}`.
- **Nunca tocar:**
  - `shared.json`, exceto na primeira instalação, e só se `orquestracao.prefs` ainda não existir;
  - `models.json` e `goat-herdr.json`;
  - templates com a marca `<!-- herdr-models: gerado; edite com herdr-models, não à mão -->`.
- **Arquivo editado pela pessoa:** a versão local fica, e a nova vai ao lado como `<nome>.novo`.
- **Backup:** `~\herdr-backup-<AAAAMMDD-HHMM>` com só o que muda. Mantém os 5 mais recentes.
- **Verificação do painel:** a cada 6 h e ao abrir. O resultado fica em `shared("goat-herdr.update")`.
- **Aba:** `tab.new` com `name: "Atualizando Goat Herdr"`, `argv` rodando `bash -lc herdr-atualizar` e `focus: true`.

## Review Focus
1. **Caminho do clone com espaços e acentos** (`Documents\Herdr Orquestracao`): as chamadas de git e a cópia funcionam. O teste da Task 1 usa uma pasta temporária com espaço e "ç".
2. **Clone com mudança local ou divergente:** o `git pull --ff-only` falha, o script para sem instalar nada e explica o que fazer. Teste na Task 3.
3. **Sem rede no `--verificar`:** sai com código 2 e `{"erro": ...}`, e o painel não mostra faixa nem trava. Teste na Task 3 (remote inválido).
4. **Papel novo no repositório numa máquina que não usa o primeiro agente da cadeia:** a cadeia é filtrada pelos agentes do `goat-herdr.json`, e nunca fica vazia, porque cai em `claude-dev`. Teste na Task 1.
5. **Arquivo travado no Windows durante a troca:** o script restaura o backup e para com o nome do arquivo. Teste na Task 2, simulando uma falha no meio da troca.

---

### Task 1: Núcleo do `herdr-atualizar` (o que instalar e como)

**Files:**
- Create: `bin/herdr-atualizar` (Python, `#!/usr/bin/env python`, como `bin/herdr-uso`)

**Interfaces:**
- Produces:
  - `destinos(clone: Path, home: Path, appdata: Path) -> dict[Path, Path]`: mapeia origem → destino conforme a tabela dos Global Constraints. Pula os templates com a marca de gerado.
  - `sha(p: Path) -> str`: sha256 em hex.
  - `decidir(dest: Path, novo: bytes, manifesto: dict[str, str], anterior: bytes | None) -> str`:
    - `"copiar"` quando o destino não existe;
    - `"igual"` quando o destino já tem o conteúdo novo;
    - `"substituir"` quando o destino bate com o manifesto, ou bate com `anterior`, ou quando não há manifesto nem `anterior`;
    - `"novo"` quando a pessoa mexeu: o destino difere do manifesto, ou, sem manifesto, difere de `anterior`.
  - `cadeia_local(texto_novo: str, texto_local: str | None, agentes: list[str]) -> str`:
    - devolve o texto novo com a linha `chain:` do arquivo local;
    - sem arquivo local, a cadeia nova é filtrada pelos templates habilitados, com a mesma regra do `configurar.ps1`: `claude-dev` sempre, mais `<agente>-dev` dos agentes, mais `deepseek-pro-dev` quando há deepseek, mais os modelos do `models.json`;
    - cadeia vazia vira `claude-dev`.
  - `remover(manifesto_antigo: dict, destinos_novos: set[Path]) -> list[tuple[Path, str]]`: para cada destino que saiu do repositório, devolve `"apagar"` se está igual ao manifesto, ou `"manter"` se a pessoa mexeu.

- [ ] **Step 1: Write the failing self-tests**, in `self_test()`, called by `--self-test`:

```python
# decidir
assert decidir(missing, b'x', {}, None) == 'copiar'
assert decidir(f_with(b'x'), b'x', {}, None) == 'igual'
assert decidir(f_with(b'old'), b'new', {str(f): sha_of(b'old')}, None) == 'substituir'
assert decidir(f_with(b'edited'), b'new', {str(f): sha_of(b'old')}, None) == 'novo'
assert decidir(f_with(b'old'), b'new', {}, b'old') == 'substituir'
assert decidir(f_with(b'edited'), b'new', {}, b'old') == 'novo'
assert decidir(f_with(b'edited'), b'new', {}, None) == 'substituir'
# cadeia_local
assert 'chain: deepseek-dev claude-dev' in cadeia_local('---\nchain: qwen-dev claude-dev\n---\nNOVO', '---\nchain: deepseek-dev claude-dev\n---\nVELHO', ['deepseek'])
assert 'NOVO' in cadeia_local('---\nchain: qwen-dev claude-dev\n---\nNOVO', '---\nchain: deepseek-dev claude-dev\n---\nVELHO', ['deepseek'])
assert 'chain: claude-dev' in cadeia_local('---\nchain: qwen-dev\n---\n', None, [])        # nunca vazia
assert 'chain: deepseek-dev claude-dev' in cadeia_local('---\nchain: qwen-dev deepseek-dev claude-dev\n---\n', None, ['deepseek'])
# destinos: clone in a temp dir whose name has a space and "ç"
d = destinos(clone, home, appdata)
assert d[clone/'bin/herdr-uso'] == home/'.local/bin/herdr-uso'
assert d[clone/'herdr-app/layouts/orquestra.json'] == home/'.config/herdr-app/layouts/orquestra.json'
assert clone/'herdr-core/templates/qwen-dev.md' not in d    # has the generated mark
# remover
assert remover({str(gone): sha_of(b'a')}, set()) == [(gone, 'apagar')]       # gone holds b'a'
assert remover({str(gone2): sha_of(b'a')}, set()) == [(gone2, 'manter')]     # gone2 holds b'edited'
```

- [ ] **Step 2: Run** `python bin/herdr-atualizar --self-test`. Expected: it fails, because the functions don't exist yet.
- [ ] **Step 3: Implement the four functions and `sha`.** `cadeia_local` reads the agents and models from `goat-herdr.json` and `models.json` only in the caller; the function receives the list ready.
- [ ] **Step 4: Run** `python bin/herdr-atualizar --self-test`. Expected: `ok`.
- [ ] **Step 5: Commit**: `git add bin/herdr-atualizar && git commit -m "herdr-atualizar: regras de preservação e destinos"`

### Task 2: Instalar com manifesto, backup e restauração (`--instalar <clone>`)

**Files:**
- Modify: `bin/herdr-atualizar`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `instalar(clone: Path, home: Path, appdata: Path, anterior_commit: str | None, primeira: bool) -> dict` devolve `{"trocados": [...], "novos": [...], "apagados": [...], "mantidos": [...], "backup": str | None}`.
    - Lança `FalhaTroca(arquivo, backup)` depois de restaurar.
    - Grava o manifesto com `commit = git rev-parse HEAD` do clone.
  - `restaurar(backup: Path, home: Path, appdata: Path) -> None`.
  - CLI: `herdr-atualizar --instalar <clone>` chama `instalar` com `primeira = manifesto ausente`, depois `herdr-models sync`, e imprime o resumo.

**Como funciona:**
- Prepara tudo numa pasta temporária, com os papéis já com a cadeia local e as decisões tomadas.
- Copia para o backup só os destinos que vão ser substituídos ou apagados.
- Troca arquivo por arquivo com `os.replace`. Se uma troca falhar, restaura o que já trocou e lança `FalhaTroca`.
- Apaga os backups além dos 5 mais recentes (`herdr-backup-*`, por nome).
- Primeira instalação: grava `herdr-app/prefs.json` em `shared.json` só se `orquestracao.prefs` ainda não existir.

- [ ] **Step 1: Write the failing self-tests** (fake clone, home and appdata in temp dirs):
  - `test_instala_e_grava_manifesto`: depois de `instalar`, todo destino existe e o manifesto tem o sha de cada um.
  - `test_atualiza_respeitando_edicao`: edite um destino à mão, mude o arquivo no clone e instale de novo. O destino fica com a edição, `<nome>.novo` tem o conteúdo novo, e ele aparece em `novos`.
  - `test_apaga_o_que_saiu`: tire um arquivo do clone e instale. O destino some e está no backup.
  - `test_falha_no_meio_restaura`: com `os.replace` falhando no 2º arquivo (monkeypatch), lança `FalhaTroca`, e o 1º destino volta ao conteúdo anterior.
  - `test_shared_so_na_primeira`: com `shared.json` contendo `orquestracao.prefs = {"text": 2}`, a primeira instalação mantém `{"text": 2}`.
  - `test_mantem_5_backups`: com 7 pastas `herdr-backup-*`, ficam as 5 mais recentes.
- [ ] **Step 2: Run** `python bin/herdr-atualizar --self-test`. Expected: falha nos testes novos.
- [ ] **Step 3: Implement** `instalar`, `restaurar`, `FalhaTroca` and the `--instalar` CLI.
- [ ] **Step 4: Run** `python bin/herdr-atualizar --self-test`. Expected: `ok`.
- [ ] **Step 5: Commit**: `git commit -am "herdr-atualizar: instalar com manifesto, backup e restauração"`

### Task 3: Atualizar e verificar (`--verificar` e sem argumentos)

**Files:**
- Modify: `bin/herdr-atualizar`

**Interfaces:**
- Consumes: Task 2 (`instalar`, `restaurar`, `FalhaTroca`), manifesto.
- Produces:
  - **`herdr-atualizar --verificar`**
    - Faz `git fetch -q` e imprime JSON `{"atual": <commit do manifesto, curto>, "nova": <origin/main curto>, "mudancas": N, "resumo": [títulos, no máximo 10]}`.
    - Sai com 0 quando há versão nova, com 1 quando está em dia, e com 2 em erro, imprimindo `{"erro": "<mensagem curta>"}`. O erro de "sem manifesto" diz para rodar o `instalar.ps1` a partir de um clone.
  - **`herdr-atualizar [--sim]`**
    1. Clone sujo ou divergente: para com o código 3, explicando, antes de mexer em qualquer coisa.
    2. Lê `hc ls`. Se algum terminal com nome `cto*` ou no padrão `<run>-<papel>-<agente>` estiver `working`, lista quais e pergunta `Atualizar mesmo assim? [s/N]`. Com `--sim`, segue.
    3. Faz `git pull --ff-only`, depois `instalar(anterior_commit=HEAD de antes)` e roda os self-tests de `herdr-delegate`, `herdr-runs`, `herdr-watch`, `herdr-ctos`, `herdr-models`, `herdr-uso` e `herdr-atualizar` (a mesma linha do `instalar.ps1`).
    4. Se um self-test falhar: `restaurar(backup)`, `git reset --keep <anterior>`, mostra o teste que falhou e sai com 4.
    5. Herdr aberto (`herdr-app status` ok): `herdr-app do layout.switch --name <layout atual do status>`.
    6. Imprime o resumo: os títulos dos commits entre o anterior e o novo, e a lista de `.novo` e de mantidos. Termina com `Pronto. Pode fechar esta aba.`

- [ ] **Step 1: Write the failing self-tests**, com um repositório "origin" bare e um clone em pastas temporárias. O `hc` e o `herdr-app` são simulados por variáveis de ambiente que trocam o comando: `HERDR_ATUALIZAR_HC` e `HERDR_ATUALIZAR_APP`.
  - `test_verificar_em_dia`: sai com 1.
  - `test_verificar_com_nova`: um commit no origin dá 0, `mudancas == 1` e o título no `resumo`.
  - `test_verificar_sem_rede`: com remote inválido, sai com 2 e o JSON tem `erro`.
  - `test_clone_sujo_para`: com arquivo modificado no clone, sai com 3 e nenhum destino muda.
  - `test_selftest_falha_volta`: com um script que falha no `--self-test`, sai com 4, os destinos voltam ao conteúdo anterior e o HEAD do clone volta ao commit anterior.
  - `test_agente_trabalhando_pergunta`: com o hc simulado listando `react-ro-front-claude` `working` e a entrada `n`, sai com 5 sem instalar.
- [ ] **Step 2: Run** `python bin/herdr-atualizar --self-test`. Expected: falha nos testes novos.
- [ ] **Step 3: Implement** `verificar()`, `atualizar(sim: bool)` and the CLI dispatch.
- [ ] **Step 4: Run** `python bin/herdr-atualizar --self-test`. Expected: `ok`.
- [ ] **Step 5: Commit**: `git commit -am "herdr-atualizar: verificar e atualizar a partir do clone"`

### Task 4: Instalador, exportação e README

**Files:**
- Modify: `instalar.ps1`, `exportar.sh`, `README.md`

**Changes:**
- **`instalar.ps1`:**
  - Adicione `git` aos pré-requisitos.
  - "Feche o Herdr" só quando não existe manifesto.
  - Troque os passos 2 e 3 (backup e cópia) e o `python -c` de preferências por `python (Join-Path $src "bin\herdr-atualizar") --instalar $src`. Se ele falhar, `exit 1` com a mensagem dele.
  - Mantenha o PATH, a statusline e os self-tests, incluindo o `herdr-atualizar --self-test`.
  - O menu roda quando não existia manifesto, ou com o novo `-Configurar`. Continuam valendo `-SemPerguntas` e `-Respostas`.
- **`exportar.sh`:**
  - Adicione `atualizar` à lista de `bin`.
  - Depois do `cp -r "$core/templates"`, apague do repositório os templates com a marca de gerado: `grep -l 'herdr-models: gerado' "$repo/herdr-core/templates/"*.md | xargs -r rm`.
  - Depois do push, rode `python "$HOME/.local/bin/herdr-atualizar" --instalar "$repo"`, para a máquina que exporta ficar com o manifesto no commit novo.
- **`README.md`:** na seção de instalação, uma subseção "Atualizar":
  - o botão no painel;
  - o comando `herdr-atualizar` no Git Bash;
  - o que nunca muda;
  - o que é o `.novo`;
  - onde fica o backup.

- [ ] **Step 1: Run** `powershell -ExecutionPolicy Bypass -File .\instalar.ps1 -SemPerguntas` nesta máquina, com o Herdr aberto. Este primeiro run, sem manifesto, ainda pede para fechar. Para testar sem fechar o Herdr de verdade, rode antes `python bin/herdr-atualizar --instalar .`, que cria o manifesto. Depois disso, o `instalar.ps1` deve passar sem pedir para fechar. Expected:
  - `herdr-atualizar ok` na linha dos self-tests;
  - nenhum `.novo`, porque os arquivos instalados vieram deste repositório.
- [ ] **Step 2: Run** `./exportar.sh` (sem mensagem). Expected:
  - nenhum `herdr-core/templates/qwen-dev.md` no diff (removido);
  - `bin/herdr-atualizar` presente.
- [ ] **Step 3: Commit**: `./exportar.sh "Instalador usa o herdr-atualizar; README: como atualizar"`

### Task 5: Aviso e botão no painel

**Files:**
- Modify: `~/.config/herdr-app/mods/orquestracao/main.js` (exportado para `herdr-app/mods/orquestracao/main.js`)

**Interfaces:**
- Consumes:
  - o JSON de `herdr-atualizar --verificar` (Task 3);
  - `shared` e `setShared`, e o `exec()` que o painel já usa para os scripts (como em `readUsage`).
- Produces:
  - `shared("goat-herdr.update")` = `{em: epochMs, codigo: 0|1|2, atual, nova, mudancas, resumo, erro?}`.

**Como funciona:**
- **Verificação:** em `init`, só no papel `panel` e fora de `checking()`:
  - verifica ao abrir, se `em` tem mais de 6 h;
  - depois, `cx.timer.every(6*3600*1000)`.
- **Faixa:** com `codigo === 0`, aparece logo abaixo do cabeçalho do resumo:
  - texto "Goat Herdr: atualização disponível · {N} mudança(s)";
  - tooltip com o `resumo` em linhas;
  - botão "Atualizar", com `accessibility_label`;
  - texto em `t.foreground`, borda `t.accent`.
- **Clique em Atualizar:**

  ```js
  run("tab.new", {
    name: "Atualizando Goat Herdr",
    argv: ["C:\\Program Files\\Git\\bin\\bash.exe", "-lc", "herdr-atualizar"],
    focus: true,
  })
  ```

- **Exibir, último grupo, "Versão":**
  - "{atual}" e "Procurar atualização", que roda a verificação agora;
  - com versão nova, também "Atualizar";
  - com `codigo === 2`, o `erro` em `t.muted`.

- [ ] **Step 1: Run** `herdr-app check orquestracao/main.js` a partir de `~/.config/herdr-app/mods`. Expected: `check passed`.
- [ ] **Step 2: Verify the strip.** Faça um commit de teste no clone, `git reset --hard HEAD~1`, e rode `herdr-atualizar --verificar` com `origin/main` à frente. O jeito mais simples: com o manifesto apontando para `HEAD~1`, clique em "Procurar atualização". Depois tire uma captura com `herdr-app shot`. Expected: a faixa com "1 mudança".
- [ ] **Step 3: Verify the button.** Clique em Atualizar pelo `herdr-app do` equivalente. Expected:
  - a aba "Atualizando Goat Herdr" abre e termina com "Pronto. Pode fechar esta aba.";
  - a faixa some na verificação seguinte.
- [ ] **Step 4: Clean up.** Feche a aba de teste e confira que as abas do espaço do usuário são as mesmas de antes.
- [ ] **Step 5: Commit**: `./exportar.sh "Painel: aviso de atualização e botão Atualizar"`
