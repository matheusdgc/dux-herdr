# herdr-custom

Personalização do [Herdr](https://herdr.dev) da Com Automação: um time de agentes por projeto, com um CTO (Claude) que entrevista a pessoa, monta o time e delega para Claude, DeepSeek e Antigravity, com failover. Tem também um painel e um canvas que mostram tudo.

## Instalar numa máquina (cerca de 15 minutos com os programas já instalados)

1. Instale os programas da tabela abaixo.
2. Clone o repositório:
   ```powershell
   git clone https://github.com/com-automacao/herdr-custom.git
   ```
3. Feche o Herdr por completo.
4. Na pasta clonada, rode o instalador:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\instalar.ps1
   ```
5. Abra o Herdr e, num terminal dele (Git Bash), mude para o layout:
   ```bash
   herdr-app do layout.switch '{"name":"orquestra"}'
   ```
6. Faça login no `claude`, no `opencode` e no `agy`. O repositório não guarda senhas nem logins.
7. O layout tem o painel **skillshare**, que não vem neste repositório. Para instalá-lo, peça a um agente no Herdr: `Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/runkids/skillshare/tree/main/herdr/skillshare-mod`.

O instalador guarda tudo o que vai substituir em `~\herdr-backup-<data>`.

## Telas

Escolha o jeito de usar as telas em **exibir → Telas** ou no PowerShell com `herdr-telas.ps1 <opção>`. Cada organização de telas tem duas opções:

| Telas | Opção | Tela principal | Outra tela | Para quê |
|---|---|---|---|---|
| Uma | `unica` (Visão geral) | `tela-unica`: terminais e painel da orquestração; skillshare recolhido | nenhuma | ver o time sem trocar de janela |
| Uma | `unica-foco` (Foco) | `tela-unica-foco`: terminais largos, painel recolhido; o botão Orquestração da barra de abas mostra quantos esperam você | nenhuma | escrever código com o máximo de espaço |
| Uma vertical | `vertical-unica` (Tudo numa coluna) | `tela-vertical`: abas em cima, terminais, o painel da orquestração e, embaixo, espaços e agentes lado a lado (Ctrl+Shift+B recolhe essa faixa) | nenhuma | usar o Herdr inteiro num monitor em pé |
| Duas lado a lado | `horizontal` (Acompanhar) | `trabalho`: terminais e barra lateral | painel à esquerda e canvas à direita | acompanhar o time inteiro o tempo todo |
| Duas lado a lado | `horizontal-canvas` (Canvas em foco) | `trabalho-foco`: só terminais, sem barra lateral (Ctrl+Shift+B traz de volta) | "Esperando você" no topo e o canvas grande | ver o fluxo e responder rápido |
| Vertical + horizontal | `vertical` (Acompanhar) | `trabalho` | na vertical, painel em cima e canvas embaixo | lista e diagrama juntos |
| Vertical + horizontal | `vertical-lista` (Lista) | `trabalho-foco` | na vertical, o painel inteiro de cima a baixo; o canvas abre pelo botão | ver muitos CTOs e papéis de uma vez |

A segunda janela é outra instância do Herdr com a pasta `~\.config\herdr-app-tela2`. Ela se liga ao mesmo `hc`, então vê os mesmos terminais, e abre maximizada na outra tela (nas opções verticais, na tela mais alta do que larga). Os mods da orquestração são os mesmos nas duas janelas, por junção de pasta, e as preferências do Exibir são copiadas da janela principal. Para voltar a uma tela só, escolha uma opção de uma tela: ela também fecha a segunda janela.

| Programa | Para quê | Obrigatório |
|---|---|---|
| Herdr (`herdr-app`) e herdr-core (`hc`) | a janela e os terminais | sim |
| Git for Windows em `C:\Program Files\Git` | Git Bash, o shell dos terminais e dos scripts | sim |
| Python 3 (comando `python` no PATH) | `herdr-runs`, `herdr-ctos`, `herdr-watch`, `herdr-preflight` | sim |
| Claude Code (`claude`) | o CTO e o template `claude-dev` | sim |
| OpenCode (`opencode`), com o modelo `opencode/deepseek-v4.1-flash-free` | o template `deepseek-dev` | para o failover |
| Antigravity CLI (`agy`) | o template `antigravity-dev` | para o failover |

## Como funciona

- **Novo CTO:** no painel Orquestração, clique em **+ CTO** e escolha o projeto (ou "Outra pasta…"). O CTO abre como aba no espaço do projeto e fica ligado a ele pelo rótulo `herdr.project`.
- **Entrevista:** na primeira vez em um projeto, o CTO lê o código e faz perguntas, uma por vez: produto, estágio, plataformas, stack, prioridades, limites e ritmo. Com as respostas, monta o time. Pode usar os papéis globais (PO, UI/UX, Back, Front, QA, Segurança, DevOps) e criar outros, como dados, IA, mobile, SRE ou growth. Ele mostra a proposta e espera o seu sim.
- **Onde fica o time:** em `<projeto>/.herdr/team.md` e `<projeto>/.herdr/roles/<papel>.md`. A pasta `.herdr/` fica fora do git do projeto.
- **Outros CTOs:** cada CTO roda `herdr-ctos` para ver o que os outros fazem (projeto, time, orquestrações, decisões). Ele lê, mas não edita outro projeto.
- **Instruções do CTO:** ficam em `herdr-core/prompts/cto.md` e entram como prompt de sistema (`claude --append-system-prompt-file`). Elas não aparecem na conversa e continuam valendo depois de um `/clear` ou de uma compactação.
- **Painel:** no topo, "Esperando você" mostra cada pergunta pendente. Abaixo, cada CTO aparece com os seus runs e os papéis por fase. Um run terminado pode ser arquivado e restaurado, e nada é apagado. O canvas agrupa as orquestrações por CTO. O botão **exibir** abre as preferências, que valem no painel e no canvas.

## O que tem aqui

| Pasta | Vai para |
|---|---|
| `bin/` (herdr-delegate, herdr-role, herdr-runs, herdr-ctos, herdr-watch, herdr-preflight, herdr-notify.ps1) | `~\.local\bin` |
| `herdr-core/` (templates, papéis globais, workflows, `config.toml` com o Git Bash) | `%APPDATA%\herdr-core` |
| `herdr-app/mods/` (orquestracao, orquestracao-canvas) e `layouts/orquestra.json` | `~\.config\herdr-app` |
| `herdr-app/prefs.json` (preferências do Exibir) | dentro de `~\.config\herdr-app\shared.json` |

## Atualizar este repositório

Toda mudança na personalização do Herdr vem para cá. Na máquina onde a mudança foi feita, rode no Git Bash:

```bash
./exportar.sh "o que mudou"
```

O script copia os arquivos da máquina para o repositório, faz o commit e o push. Sem a mensagem, ele só mostra o que mudou.

Para levar a mudança a outra máquina, rode lá `git pull` e o `instalar.ps1` de novo.
