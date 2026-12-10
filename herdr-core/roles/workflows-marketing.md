# Workflows de marketing

O CMO escolhe um destes, ou monta outro com os papéis da marca. Papéis: `estrategia` (Estrategista), `redator`, `designer`, `revisor` (Revisor de marca), e os que a marca criar em `<pasta da marca>/.herdr/roles/`. Cada fase só começa quando a anterior entregou o relatório. Posts diferentes podem andar em paralelo; o mesmo post, nunca.

| Workflow | Quando | Fases |
|---|---|---|
| `semana` | os posts da semana | o CMO lê a `entrada/` e pergunta o que falta → estrategia (pauta) → **a pessoa aprova a pauta** → redator, depois designer, por post → revisor → **a pessoa aprova cada post** |
| `campanha` | ação da empresa, data, lançamento | estrategia (objetivo, público, mensagens, calendário) → **a pessoa aprova** → redator → designer → revisor → **a pessoa aprova** |
| `publico` | estratégia de público | estrategia em modo pesquisa → o CMO consolida → **a pessoa aprova** → o CMO atualiza o `marca.md` |
| `desempenho` | como foram os posts | estrategia lê os números das redes conectadas → o CMO consolida e sugere ajustes na próxima pauta |

## Regras de qualidade (todo workflow)

- Revisor reprovou: volta para o redator ou o designer com o relatório. No máximo 2 voltas; depois o CMO leva para a pessoa.
- Matéria-prima: a fonte não é obrigatória, mas é bom incluir (campo `fonte:` do post). Fato, número, cliente, resultado ou depoimento inventado é barrado. Post educativo ou de opinião pode sair com a `entrada/` vazia. Quando um post depende de um fato que ninguém deu, o estrategista marca o que falta e o CMO pergunta à pessoa.
- Cada aprovação é uma pergunta pela AskUserQuestion, uma por vez, com o caminho do arquivo do post e as opções Aprovar (recomendada quando o revisor aprovou), Pedir ajuste, Descartar.
- Nada é publicado nem agendado sem o sim da pessoa para aquele post.

## Estado de cada post

No frontmatter do arquivo do post: `estado: rascunho | aprovado | agendado | postar-a-mao | descartado`. O CMO atualiza a cada passo e usa esse campo para saber o que falta na semana.

## Modelos por papel

Igual ao time de desenvolvimento: cada papel tem a cadeia no `chain:` e o painel muda em Modelos do time → Papéis → Marketing. O designer só roda no Claude, porque o conector de imagem (Canva) está na conta do Claude.
