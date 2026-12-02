# Atualizador do Goat Herdr: design

## Por que
Atualizar outra máquina hoje é: fechar o Herdr, `git pull`, rodar `instalar.ps1`. E rodar de novo o instalador estraga a configuração local:
- as cadeias de modelos dos papéis voltam às da máquina que exportou o repositório;
- as escolhas do Exibir voltam ao padrão;
- o `config.toml` do hc é sobrescrito.

A pessoa quer atualizar por um botão dentro do Herdr, sem perder nada do que configurou.

## Objetivos
- O painel avisa quando há versão nova e atualiza num clique, com o Herdr aberto.
- Atualizar nunca troca o que a pessoa configurou ou mudou à mão.
- Um único caminho de cópia serve à instalação e à atualização.

## Fora do escopo
- Atualizar sozinho, sem clique: foi recusado, porque pode entrar no meio de uma orquestração.
- Atualizar o próprio Herdr, o hc, o Claude Code ou outros agentes.
- Voltar para uma versão anterior por botão: o backup continua existindo, e voltar é à mão.

## Seria um fracasso se
- uma atualização parasse no meio e deixasse metade dos arquivos novos;
- as cadeias, as preferências ou os modelos registrados mudassem sem a pessoa pedir;
- um agente trabalhando tivesse o script trocado por baixo sem aviso.

## Abordagens consideradas
1. **Escolhida:** o botão abre uma aba do Herdr que roda o atualizador. O processo sobrevive à troca do próprio painel, e o progresso e os erros ficam visíveis ali.
2. Rodar escondido e mostrar o resultado no painel. Recusada, porque a atualização substitui o painel e pode interromper a si mesma.
3. O botão só faz `git pull` e manda rodar o instalador. Recusada, porque continua exigindo fechar o Herdr e estragando a configuração.

## Como funciona

### Script `herdr-atualizar`
É Python, fica em `bin/` e vai para `~/.local/bin` como os outros.
- `herdr-atualizar --verificar` faz `git fetch` no clone e imprime um JSON: `{atual, nova, mudancas: N, resumo: [títulos dos commits]}`. Sai com 0 quando há versão nova e com 1 quando está em dia.
- `herdr-atualizar` (sem argumentos):
  1. faz `git pull --ff-only`. Se o clone tiver mudanças locais ou divergir, para e explica;
  2. instala;
  3. roda os self-tests;
  4. recarrega o layout (`herdr-app do layout.switch --name <atual>`) quando o Herdr está aberto;
  5. mostra o que mudou (os títulos dos commits entre a versão anterior e a nova).
- `herdr-atualizar --instalar <clone>` só instala, sem `git`. É o que o `instalar.ps1` chama.
- `--self-test` cobre a regra de preservação e a do manifesto.

### Onde está o clone
O instalador grava `%APPDATA%\herdr-core\goat-herdr-instalacao.json` com:
- `clone` (caminho);
- `commit` instalado;
- `manifesto`: para cada arquivo instalado, o destino e o hash do conteúdo instalado.

### Regra de preservação
Para cada arquivo do repositório:
- **Destino não existe:** copia.
- **Destino igual ao hash do manifesto:** a pessoa não mexeu, então substitui.
- **Destino diferente do manifesto:** a pessoa mexeu, então mantém o dela, grava a versão nova ao lado como `<nome>.novo` e lista no fim.
- **Sem manifesto** (instalação antiga): trata como "a pessoa mexeu" só quando o destino difere do arquivo novo e também do arquivo da versão anterior no git (`git show <commit anterior>:<caminho>`). Sem commit anterior conhecido, substitui e guarda backup.

**Casos especiais, sempre preservados:**
- **Papéis (`roles/*.md`):** a linha `chain:` local é mantida, e o resto do arquivo segue a regra geral. Um papel novo no repositório recebe a cadeia filtrada pelos agentes que a pessoa usa, do `goat-herdr.json`, como o `configurar.ps1` já faz.
- **`config.toml`:** entra na regra geral (o hash protege a edição da pessoa).
- **`shared.json` (preferências do Exibir, layout):** a atualização nunca toca. Só a primeira instalação grava as preferências padrão, e só quando ainda não existem.
- **Arquivos que o hc gera:** `models.json`, os templates de modelos registrados (`herdr-models sync`) e o `goat-herdr.json` não estão no repositório, então nunca são tocados. Depois de copiar, roda `herdr-models sync`, para os templates gerados acompanharem mudanças no modelo base.

**Backup:** antes de substituir, copia o que vai mudar para `~\herdr-backup-<data>`, só os arquivos que mudam. Mantém os 5 últimos.

**Tudo ou nada:** primeiro copia tudo para uma pasta temporária e confere. Depois troca arquivo por arquivo; se uma troca falhar, restaura do backup o que já trocou e para com o erro.

### Agentes trabalhando
Antes de instalar, lê `hc ls`. Se algum terminal de papel (`<run>-<papel>-<agente>`) ou de CTO estiver com status `working`, mostra quais e pergunta "Atualizar mesmo assim? [s/N]". Fora do Herdr, sem terminal, `--sim` pula a pergunta.

### Painel
- **Verificação:** a cada 6 h, e ao abrir, roda `herdr-atualizar --verificar` em segundo plano. O resultado fica no `shared("goat-herdr.update")`, para as duas janelas e o canvas não repetirem o `git fetch`.
- **Aviso:** com versão nova, aparece uma faixa discreta no topo da lista: "Goat Herdr: atualização disponível · N mudanças", com os títulos ao passar o mouse e o botão **Atualizar**. Também aparece em Exibir, no fim: "Versão: <commit curto> · Procurar atualização" / "Atualizar".
- **Clique:** `tab.new` com `name: "Atualizando Goat Herdr"`, rodando `herdr-atualizar` no Git Bash, com foco na aba. Quando termina, a aba fica aberta com o resumo, para a pessoa ler e fechar.
- **Sem clone ou sem git:** o item de Exibir diz "Instalado sem o repositório: rode instalar.ps1 a partir de um clone para ativar as atualizações", e não aparece faixa.

### Instalador
O `instalar.ps1` fica com:
- os pré-requisitos (como hoje, mais o `git`);
- a pergunta de fechar o Herdr, só na primeira instalação (sem manifesto);
- a chamada `herdr-atualizar --instalar <clone>`;
- a statusline;
- o PATH;
- o menu (`configurar.ps1`), só na primeira instalação, ou com `-Configurar`.

Sai a cópia direta de arquivos e sai o reset das preferências.

### README
- A seção de instalação ganha "Atualizar": pelo botão, ou `herdr-atualizar` no Git Bash.
- `exportar.sh` passa a incluir `herdr-atualizar` em `bin/`.

## Decisões que tomei depois da revisão (a pessoa pode mudar)
- **Instalação antiga, sem manifesto:** o "commit anterior" é o HEAD do clone antes do `git pull`, que o `herdr-atualizar` conhece. Quando não há commit anterior (`git pull` à mão seguido de `--instalar`), o arquivo é substituído com backup, como o instalador de hoje já fazia. Cadeias e `shared.json` continuam preservados sempre. Depois dessa primeira vez, existe manifesto e vale a regra do hash.
- **Templates gerados:** o `exportar.sh` deixa de copiar templates com a marca de gerado pelo `herdr-models`, e o atualizador também os ignora, para o caso de algum já estar no repositório. Cada máquina gera os seus pelo `sync`.
- **Versão "atual":** é o `commit` do manifesto, o que está instalado. O `exportar.sh` atualiza o manifesto depois de gravar, para a máquina que exporta não ver uma atualização que não existe.
- **Arquivo que saiu do repositório:** é apagado com backup quando está igual ao manifesto. Quando a pessoa mexeu nele, fica, e entra na lista do fim.
- **Self-test falhou depois de trocar:** restaura tudo do backup, volta o clone ao commit anterior (`git reset --keep`) e mostra o teste que falhou. A orquestração nunca fica quebrada por uma atualização.
- **Rodar o comando na aba:** `tab.new` aceita `argv`, então a aba roda `bash -lc "herdr-atualizar"` direto.

## Fica com quem constrói
- O texto exato das mensagens, em português e curto, no tom do resto.
- O formato do resumo no fim.
- Como o painel desenha a faixa, seguindo as regras de contraste e de rótulo do painel.
