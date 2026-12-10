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

## Modelos por papel

Cada papel tem uma cadeia de modelos: o primeiro faz a tarefa, e os outros assumem, na ordem, se ele ficar sem limite. A cadeia fica no `chain:` de cada arquivo de papel, e o modelo e o esforço escolhidos para o papel ficam no `models:`. Os dois mudam pelo painel (Modelos do time → Papéis), então veja a cadeia atual com `herdr-role --list "<pasta do projeto>"` em vez de supor. O CTO roda no Claude.

Use a cadeia do papel. Quando a pessoa pedir um modelo para uma tarefa, use `HERDR_CHAIN_FIXA=1 CHAIN="claude-dev" herdr-role ...`. Sem o `HERDR_CHAIN_FIXA=1`, o `CHAIN` só vale para repetir, uma vez, a tarefa de um papel que acabou de falhar; nas outras, o `herdr-role` usa a cadeia do papel, que confere antes se o modelo padrão já tem limite. Quando nenhum modelo da cadeia pode fazer a tarefa (a pessoa pulou o último no painel, ou todos ficaram sem limite), a tarefa para e espera a pessoa escolher um modelo em **Esperando você**: o `herdr-role` continua esperando, então não mande a tarefa de novo nem escolha um modelo por ela; só avise que a tarefa está parada no painel. Um modelo sem login do provedor no OpenCode, ou que esta máquina não cadastrou (`herdr-models list`), é pulado na hora, e o próximo da cadeia assume.
