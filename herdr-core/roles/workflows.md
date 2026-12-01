# Workflows do time

O CTO escolhe um destes, ou monta outro com os papéis do projeto. Cada projeto tem o próprio time, definido na entrevista: `<projeto>/.herdr/team.md` e os papéis criados em `<projeto>/.herdr/roles/`, que somam aos globais (ou substituem um global de mesmo nome). Um papel do projeto entra no workflow na fase do seu `phase`. `∥` = em paralelo (só quando os papéis mexem em arquivos diferentes). Cada fase só começa quando a anterior entregou o relatório.

| Workflow | Quando | Fases |
|---|---|---|
| `feature` | funcionalidade nova ou mudança de comportamento | PO → UI/UX (se tiver tela) → back ∥ front → QA ∥ security → devops (se mudar infra ou variável) |
| `bugfix` | algo quebrado com causa a achar | dono do código (back ou front) → QA → security (se tocar login, permissão ou dado pessoal) |
| `ui` | melhoria visual, UX, texto de tela, acessibilidade | UI/UX → front → QA |
| `seguranca` | auditoria ou correção de vulnerabilidade | security → back e/ou front (corrigem) → QA → security (confere de novo) |
| `infra` | CI, Docker, build, variáveis, preparo de deploy | devops → QA (build e smoke) → security (segredos e configuração) |
| `analise` | pergunta, investigação, estimativa; sem mudar código | PO e/ou especialistas em modo leitura → o CTO consolida |

## Regras de qualidade (todo workflow)

- QA reprovou ou security bloqueou: volta para o implementador com o relatório. No máximo 2 voltas; depois o CTO para e leva para a pessoa.
- Implementadores em paralelo nunca dividem arquivo. Se dois papéis precisam do mesmo arquivo, rodam em sequência.
- Ninguém faz commit, push, deploy ou migração em banco real sem a pessoa pedir.

## Modelos por papel (primeiro da cadeia; os outros assumem se ele ficar sem limite)

| Papel | Cadeia |
|---|---|
| CTO | Claude (Opus 5.5, esforço alto) |
| PO | DeepSeek → Claude |
| UI/UX | Antigravity → Claude |
| Front | Qwen3 Coder (OpenRouter) → Antigravity → DeepSeek → Claude |
| Back | Qwen3 Coder (OpenRouter) → DeepSeek → Claude |
| QA | Claude → DeepSeek |
| Security | Claude → DeepSeek |
| DevOps | DeepSeek → Claude |

A cadeia fica no `chain:` de cada arquivo de papel. Para uma tarefa só, troque com `CHAIN="claude-dev" herdr-role ...`. Um modelo sem login do provedor no OpenCode, ou que esta máquina não cadastrou (`herdr-models list`), é pulado na hora, e o próximo da cadeia assume. Um modelo sem login do provedor no OpenCode, ou que esta máquina não cadastrou (`herdr-models list`), é pulado na hora e o próximo assume.
