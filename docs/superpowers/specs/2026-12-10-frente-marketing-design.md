# Frente de marketing: um líder próprio, o CMO

## Por quê

Hoje o Dux Herdr orquestra só desenvolvimento: o CTO recebe uma tarefa, escolhe um workflow e delega a papéis (PO, front, back, QA...) em repositórios git. A pessoa quer orquestrar a empresa inteira, frente por frente. A primeira frente fora do código é **marketing**:

- posts semanais para Instagram e LinkedIn;
- ações da empresa (campanhas, datas, lançamentos);
- estratégia de público.

O desenvolvimento continua em repositórios git. As outras frentes trabalham numa pasta comum do computador ou do Google Drive (que neste PC é só mais uma pasta). Uma pasta por marca, começando pela empresa da própria pessoa.

## Objetivo

- Abrir um **líder de marketing (CMO)** pela mesma porta do CTO, numa pasta de marca, e trabalhar com ele como se trabalha com um CTO: pedir, acompanhar no painel, responder em **Esperando você**.
- Toda semana sair com os posts da semana prontos para revisar, feitos só com matéria-prima real.
- Nada vai para uma rede social sem o "sim" da pessoa para aquele post.
- A mesma base serve para as próximas frentes (estratégia, vendas, financeiro) sem refazer o código.

## Não é objetivo

- Postar sozinho, agendar sem aprovação ou responder comentários e DMs.
- Gerar vídeo (o Pack C continua cuidando de vídeo; o CMO pode pedir o roteiro de um reel, não o arquivo).
- Tráfego pago, anúncios ou orçamento.
- Trocar o CTO: CTO e CMO são líderes lado a lado, cada um na sua pasta.

## Não pode acontecer (mesmo funcionando)

- Post com fato, número, cliente ou depoimento inventado.
- Nome da marca, pasta do Drive ou dado da empresa no repositório público. Tudo da marca mora na pasta da marca.
- Os papéis de marketing aparecerem para o CTO (ou os de dev para o CMO) e confundirem a escolha de papéis.
- Pergunta do CMO perdida no texto: ele usa o mesmo gancho `herdr-pergunta` do CTO.

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| **Líder próprio (CMO)** com a mesma estrutura do CTO | 1 a 2 dias; generaliza "líder" no código; serve para as próximas frentes | **Escolhido pela pessoa** |
| CTO de hoje com papéis de marketing | meio dia; mas o CTO é todo de código (worktree, git diff, QA de testes) e se chamaria CTO | descartado |
| Fora do Dux Herdr, com tarefa agendada e skills | ~2h; perde painel, time, troca de modelo por limite e aprovação em Esperando você | descartado |

## Desenho

### 1. "Líder" em vez de "CTO" no código

Hoje quatro lugares reconhecem um líder só pelo template `cto`:

- `team.js` → `isCto(t)` (e, a partir dele, Esperando você, a lista de CTOs, `ctoOfProject`, os toasts do painel);
- `herdr-watch` (duas vezes): toast do Windows quando o líder para;
- `herdr-ctos`: o que cada líder vivo está fazendo.

Eles passam a aceitar qualquer template da lista de líderes: `cto` e `cmo`. Uma frente nova entra acrescentando o nome do template a essa lista. O nome do terminal segue o padrão do CTO: `cmo-<pasta>`.

`herdr-ctos` mostra a frente de cada líder ("CTO", "CMO"). Assim o CMO pode ler o que os CTOs entregaram, e uma funcionalidade nova vira matéria-prima real de post.

### 2. Template e instruções do CMO

- `herdr-core/templates/cmo.md`: igual ao do CTO (`claude --settings .../cto-settings.json --append-system-prompt-file .../prompts/cmo.md`). Reusa o gancho de perguntas sem mudança.
- `herdr-core/prompts/cmo.md`: as instruções do líder de marketing, no molde do `cto.md` (Sua marca → Entrevista → O time → Como trabalhar → Limites), sem nada de código: sem worktree, sem git, sem preflight, sem QA de testes. Genéricas: nenhuma marca citada.

### 3. A pasta da marca

```
<pasta da marca>/
  marca.md        quem é, pilares, voz, público, ritmo da semana, regras (o "team.md" do marketing)
  entrada/        matéria-prima da semana: prints, fotos, notas, números que a pessoa joga aqui
  posts/<ano>-S<semana>/   um arquivo por post (<dia>-<rede>-<tema>.md) e as imagens dele
  .herdr/team.md  o time da marca, como no dev
  .herdr/roles/   papéis só desta marca, se a entrevista criar algum
  .herdr/runs/    relatórios de cada rodada, como no dev
```

**Primeira vez (entrevista):** sem `marca.md`, o CMO lê o que já existe (skills de marca instaladas, pastas de identidade no Drive, site) e entrevista uma pergunta por vez pela AskUserQuestion: o negócio, o público, os pilares, a voz, o ritmo de posts por rede, o que nunca dizer. Escreve o `marca.md` e mostra para a pessoa aprovar. Para a primeira marca, a skill de posts que a pessoa já tem dá os pilares e a voz quase prontos.

### 4. Papéis de marketing (globais)

Ficam em `herdr-core/roles/` com um campo novo no frontmatter, `area: marketing`. Os papéis de dev ganham `area: dev` (sem o campo, vale `dev`). `herdr-role --list` mostra só os papéis da área da pasta, lida do `area:` do `.herdr/team.md` (sem ela, `dev`). A aba Modelos do time → Papéis não está presa a uma pasta, então ganha uma chave Desenvolvimento / Marketing no topo, que abre na frente do líder em foco (decisão minha).

| Papel | Faz | Fase | Cadeia inicial |
|---|---|---|---|
| `estrategista` | pauta da semana, campanhas, estudo de público; diz a matéria-prima de cada post | Estratégia | claude-dev deepseek-dev |
| `redator` | texto do post, legenda, roteiro de carrossel ou reel, na voz da marca | Criação | claude-dev deepseek-dev |
| `designer` | arte do post (Canva ou geração de imagem) a partir do texto aprovado | Criação | claude-dev |
| `revisor-marca` | confere cada post contra pilares, voz e a regra da matéria-prima real; aprova ou devolve | Revisão | claude-dev deepseek-dev |

O designer só roda no Claude, porque os conectores de imagem (Canva e outros) estão na conta do Claude. Sem conector disponível, ele entrega o briefing da arte em texto.

O painel ganha as fases de marketing na ordem: Estratégia → Criação → Revisão. Agendar não é um papel, é um passo do próprio CMO (item 6), então não vira fase (decisão minha).

### 5. Workflows de marketing

Num arquivo próprio, `herdr-core/roles/workflows-marketing.md`, que o CMO lê no lugar do `workflows.md`:

| Workflow | Quando | Fases |
|---|---|---|
| `semana` | os posts da semana | CMO pede a matéria-prima da semana (lê `entrada/` e pergunta o que falta) → estrategista monta a pauta → **pessoa aprova a pauta** → redator, depois designer, por post (posts diferentes em paralelo) → revisor-marca → **pessoa aprova cada post** |
| `campanha` | ação da empresa, data, lançamento | estrategista (objetivo, público, mensagens, calendário) → **pessoa aprova** → redator → designer → revisor-marca → **pessoa aprova** |
| `publico` | estratégia de público | estrategista em modo pesquisa → CMO consolida → **pessoa aprova** → o CMO atualiza o `marca.md` |
| `desempenho` | como foram os posts | estrategista lê os números das redes conectadas → CMO consolida e sugere ajustes na próxima pauta |

Regras de qualidade de todo workflow:

- Revisor devolveu: volta para o redator ou designer com o relatório. No máximo 2 voltas; depois o CMO leva para a pessoa.
- Matéria-prima (decidido pela pessoa): a fonte não é obrigatória, mas é bom incluir. Quando existe uma (um arquivo da `entrada/`, a entrega de um CTO, um link), o estrategista a indica na pauta e o redator a registra no campo `fonte:` do arquivo do post. O revisor não barra post sem fonte; barra fato, número, cliente ou depoimento inventado. Post educativo ou de opinião pode sair mesmo com a `entrada/` vazia. Quando um post depende de um fato que ninguém deu, o estrategista marca o que falta, e o CMO pergunta à pessoa.
- Cada aprovação é uma pergunta pela AskUserQuestion com o caminho do arquivo do post e as opções Aprovar (recomendada quando o revisor aprovou), Pedir ajuste, Descartar.

### 6. Publicação

Depois do "sim" da pessoa para um post, o CMO pergunta uma vez se agenda (com data e hora sugeridas) ou se a pessoa posta à mão. Agendar usa o conector de publicação que a pessoa já tem (Zernio). Sem conta conectada para aquela rede, o post fica pronto na pasta para a pessoa postar.

Cada arquivo de post guarda o estado no frontmatter: `estado: rascunho | aprovado | agendado | postar-a-mao | descartado` (decisão minha). É por ele que o CMO sabe o que falta na semana.

**Primeiro passo da construção:** confirmar que um papel delegado no `claude-dev` recebe os conectores (Canva, Zernio, Instagram) sem parar em pedido de permissão. Designer, agendamento e desempenho dependem disso.

### 7. Painel

- O botão "Novo CTO" vira "Novo líder", com a escolha da frente (Desenvolvimento, Marketing) antes da pasta. Marketing abre o `cmo` na pasta escolhida.
- A lista "CTOs" vira "Líderes" e mostra a frente de cada um.
- Esperando você, o toast do Windows e a leitura de perguntas no texto valem para o CMO como valem para o CTO (vêm do item 1).

### 8. Repositório

- `exportar.sh` e `instalar.ps1` levam o template, as instruções e os papéis novos.
- README: uma seção "Outras frentes: marketing" explicando o CMO, a pasta da marca e o fluxo da semana.

## Limites conhecidos

- A semana começa quando a pessoa abre ou chama o CMO; não há disparo automático.
- O designer depende de conector do Claude para gerar imagem; sem ele entrega só o briefing.
- Os números de desempenho só existem para redes conectadas.

## Fica com quem implementa

- Como guardar a lista de líderes nos três lugares (constante repetida ou lida de um arquivo).
- O texto exato de `prompts/cmo.md` e dos quatro papéis, seguindo o molde do CTO e as regras acima.
- Como o painel lê a área da pasta para filtrar os papéis.
