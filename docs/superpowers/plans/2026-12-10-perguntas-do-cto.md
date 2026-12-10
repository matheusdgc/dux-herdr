# Perguntas do CTO que não se perdem — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Toda pergunta do CTO para a pessoa chega como caixa de pergunta (AskUserQuestion) e aparece com o texto em **Esperando você**.

**Architecture:** Um gancho `Stop` do Claude Code (`herdr-pergunta`, Python) bloqueia uma vez o fim de turno do CTO que terminou com pergunta escrita e manda refazê-la pela caixa. O template `cto` liga o gancho com `--settings`. O painel passa a achar pergunta em qualquer parte da última resposta.

**Tech Stack:** Python 3 (scripts em `~/.local/bin`), bash (template hc), JavaScript dos mods do Herdr (`team.js`).

**Spec:** `docs/superpowers/specs/2026-12-10-perguntas-do-cto-design.md`

Arquivos vivos (editar aqui; `./exportar.sh` copia para o clone): `~/.local/bin/`, `%APPDATA%/herdr-core/`, `~/.config/herdr-app/mods/`.

## Global Constraints

- Repositório público: nada de caminho desta máquina, e-mail ou nome de projeto privado nos arquivos exportados.
- O gancho nunca bloqueia duas vezes seguidas: `stop_hook_active` verdadeiro sempre deixa parar.
- Os ganchos do `~/.claude/settings.json` (ai-memory) continuam rodando no CTO.
- Texto para a pessoa em português.

## Review Focus

1. Resposta com "?" só dentro de bloco de código (```) ou citação (`>`): não bloqueia. Teste na Task 1.
2. Entrada vazia, JSON inválido ou sem `last_assistant_message`: deixa parar, sem erro na tela. Teste na Task 1.
3. Gancho rodando pelo Claude Code no Windows (shell do gancho, `python` no PATH, `$HOME`): conferir de verdade na Task 2, não só no autoteste.
4. Pergunta no meio de uma resposta longa, com outro parágrafo depois: o painel acha. Teste na Task 3.
5. URL com "?" (`https://x.com/a?b=1`) no fim de uma linha: não conta como pergunta. Testes nas Tasks 1 e 3.

---

### Task 1: `herdr-pergunta`, o gancho Stop

**Files:**
- Create: `~/.local/bin/herdr-pergunta`
- Modify: `exportar.sh:13` (lista de `cp` dos scripts), `~/.local/bin/herdr-atualizar:838` (`SELF_TESTS`), `instalar.ps1:59` (linha dos autotestes)

**Interfaces:**
- Produces: `perguntas(texto: str) -> list[str]` (linhas que terminam em "?", sem as de bloco de código, citação ou que terminam numa URL) e `decidir(entrada: dict) -> dict | None` (o JSON de bloqueio, ou None para deixar parar). CLI: lê o JSON do gancho no stdin, imprime o bloqueio ou nada, sai 0. `--self-test` imprime `self-test ok`.

- [ ] **Step 1: Write the failing test** (`self_test()` no próprio script, como os outros `herdr-*`)

```python
assert perguntas('Feito.\n\nA Sophia atende suporte, ou fica só em vendas?\n\nO resto está pronto.') == ['A Sophia atende suporte, ou fica só em vendas?']
assert perguntas('```\nif x?\n```\n> ele disse: e agora?\nVeja https://x.com/a?b=1?') == []
assert perguntas('Tudo pronto.') == []
assert decidir({'stop_hook_active': True, 'last_assistant_message': 'Sigo?'}) is None
assert decidir({'last_assistant_message': 'Tudo pronto.'}) is None
assert decidir({}) is None
d = decidir({'last_assistant_message': 'Resumo.\nSigo com o deploy?'})
assert d['decision'] == 'block' and 'Sigo com o deploy?' in d['reason'] and 'AskUserQuestion' in d['reason']
```

Mais um caso pela CLI: `echo 'não é json' | herdr-pergunta` sai 0 sem imprimir nada.

- [ ] **Step 2: Run test to verify it fails**

Run: `python ~/.local/bin/herdr-pergunta --self-test`
Expected: falha (`perguntas` ainda não existe).

- [ ] **Step 3: Implement `perguntas` e `decidir`**

O `reason` cita a primeira pergunta achada (e "e mais N" se houver) e diz: refaça cada pergunta à pessoa pela ferramenta AskUserQuestion, uma por vez, com opções prontas e uma marcada como recomendada; deixe no texto só o resumo. Uma URL no fim da linha não conta (`https?://\S*\?$`).

- [ ] **Step 4: Run test to verify it passes**

Run: `python ~/.local/bin/herdr-pergunta --self-test`
Expected: `self-test ok`

- [ ] **Step 5: Ligar aos autotestes e à exportação**

Adicionar `pergunta` à lista `herdr-{...}` do `exportar.sh`, `'herdr-pergunta'` ao `SELF_TESTS` do `herdr-atualizar` e `herdr-pergunta --self-test >/dev/null && echo '   herdr-pergunta ok';` ao `instalar.ps1`.
Run: `python ~/.local/bin/herdr-atualizar --self-test`
Expected: `self-test ok`

### Task 2: o CTO abre com o gancho, e a regra no `cto.md`

**Files:**
- Create: `%APPDATA%/herdr-core/prompts/cto-settings.json` (em `prompts/`, que o exportar e o atualizador já copiam)
- Modify: `%APPDATA%/herdr-core/templates/cto.md:4` (linha `command:`), `%APPDATA%/herdr-core/prompts/cto.md` (linhas 20, 108 e 112)

**Interfaces:**
- Consumes: CLI do `herdr-pergunta` (Task 1).

- [ ] **Step 1: Teste que falha, de verdade**

Abrir um Claude descartável com o mesmo comando do template numa pasta temporária do scratchpad (`hc run --bg --no-parent --name teste-pergunta --cwd <pasta> ...`), pedir "Responda só com a pergunta: posso continuar?" e ler a tela (`hc read teste-pergunta`). Antes da mudança: o turno termina com a pergunta no texto.

- [ ] **Step 2: Escrever o `cto-settings.json` e trocar o `command:`**

`{"hooks": {"Stop": [{"hooks": [{"type": "command", "command": "python \"$HOME/.local/bin/herdr-pergunta\""}]}]}}` e `command: claude --settings "$APPDATA/herdr-core/prompts/cto-settings.json" --append-system-prompt-file "$APPDATA/herdr-core/prompts/cto.md"`. Se o shell do gancho no Windows não expandir `$HOME`, usar o que funcionar sem caminho desta máquina no arquivo (anotar a decisão).

- [ ] **Step 3: Repetir o teste do Step 1**

Expected: a tela mostra o gancho ("Stop hook") e, em seguida, a caixa de pergunta; o `hc get --json teste-pergunta` fica `blocked`. Depois: `hc kill teste-pergunta; hc rm teste-pergunta` (a aba de teste não pode ficar nos espaços da pessoa).

- [ ] **Step 4: Regra no `cto.md`**

Linha 20: a caixa vale o tempo todo, não só na entrevista. Linha 108 ("pergunte uma vez, antes de delegar"): pela AskUserQuestion. Linha 112 (entrega): decisões que só a pessoa pode tomar vão pela AskUserQuestion, uma por vez; o resumo fica no texto.

### Task 3: o painel acha a pergunta em qualquer parte da resposta

**Files:**
- Modify: `~/.config/herdr-app/mods/orquestracao/team.js:118-131` (`lastQuestion`), copiar o `team.js` igual para `orquestracao-canvas/`
- Test: `scratchpad/spec.mjs`

**Interfaces:**
- Produces: `lastQuestion(text: string) -> string | null` passa a devolver a primeira pergunta da última resposta, com ` (+N perguntas)` quando houver mais. O resto do painel (`readQuestions`, `proseAsk`) não muda.

- [ ] **Step 1: Write the failing test** (em `spec.mjs`)

```js
const tela = "● Resumo do que fiz.\n\n  A Sophia atende suporte, ou fica só em vendas?\n\n  O resto está pronto.\n\n✻ Cogitated for 2m 5s\n";
assert.strictEqual(lastQuestion(tela), "A Sophia atende suporte, ou fica só em vendas?");
assert.strictEqual(lastQuestion("● Sigo com A?\n\n  E com B?\n\n✻ Brewed for 3s\n"), "Sigo com A? (+1 pergunta)");
assert.strictEqual(lastQuestion("● Veja https://x.com/a?b=1\n\n✻ Brewed for 3s\n"), null);
assert.strictEqual(lastQuestion("> pedido anterior?\n● Feito.\n\n✻ Brewed for 3s\n"), null);
```

A última resposta começa na última linha com `●`/`⏺` antes do fim de turno (a linha do pedido da pessoa, `>`, fica fora).

- [ ] **Step 2: Run it to make sure it fails**

Run: `node scratchpad/spec.mjs`
Expected: falha no primeiro assert (hoje só o último parágrafo é lido).

- [ ] **Step 3: Implementar** a leitura da resposta inteira, com as mesmas regras de "o que é pergunta" da Task 1.

- [ ] **Step 4: Run tests**

Run: `node scratchpad/spec.mjs` e `herdr-app check` nos dois `main.js`.
Expected: `spec ok` e as duas checagens passando.

### Task 4: README, todos os testes, exportar

- [ ] Parágrafo no README, perto de **Esperando você**: o CTO pergunta sempre pela caixa; uma pergunta solta no texto faz o CTO refazê-la; o painel mostra a pergunta de qualquer parte da resposta.
- [ ] Rodar os 10 autotestes (`herdr-*`) e o `spec.mjs`. Expected: todos `self-test ok` e `spec ok`.
- [ ] `./exportar.sh "<mensagem>"`. Expected: `Gravado e enviado`.
