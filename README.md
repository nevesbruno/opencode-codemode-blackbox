# opencode-codemode-blackbox

Painel lateral do OpenCode Desktop para observar o uso do Code Mode por sessão.

- Lê o SQLite em modo somente leitura, sem coletor e sem escrita.
- Atualiza por evento da sessão e por polling de 2 s enquanto a aba está focada e não pausada.
- RPC `codemode-panel.inspect`, com script e saída completos para o detalhe.
- RPC `codemode-panel.chat`, especialista por execução com dossiê readonly e issues.
- Aba `Blackbox` em `side`, 380 px, com comando e lançador do próprio painel.

## Estrutura

- `src/inspect.ts`: consulta SQLite readonly e agrega a sessão inteira.
- `src/rpc.ts` e `src/index.ts`: contrato e registro do RPC.
- `src/chat.ts`, `src/triage.ts`, `src/insights.ts`: especialista, dossiê e captura de insights.
- `plugin.toml` (raiz) e `gui/init.ts`: GUI plugin no contrato 1.22, carregado direto pelo desktop.
- `gui/panel.ts`, `gui/metrics.ts`, `gui/detail.ts`, `gui/triage.ts`, `gui/tape.ts`: telas.
- `gui/lib/`: markdown, formatadores, modelo de métricas, painel de bordo (`home.ts`) e fases (lógica pura, testada).
- `tests/`: servidor e lógica pura da GUI.

## Validação

```bash
bun test
bun run typecheck
bun run validate:gui
```

`typecheck` roda o tsconfig do servidor e o da GUI contra os tipos do contrato
1.22 em `node_modules/@opencode/plugin/gui-experimental`. `validate:gui` confere
`plugin.toml` contra `plugin.schema.json`.

## Recarga

Depois de instalar ou alterar a pasta `gui/`, abra
**Settings > Extensions > Plugins**, encontre `Blackbox` e use **Reload** (ou
mantenha o desktop com `--plugin-hot` para recarregar ao salvar um arquivo).
Não é preciso reiniciar o desktop nem o servidor.

## Auto-referência do pacote

O resolvedor de plugin local do SDK usa `name/subpath`. O link
`node_modules/codemode-panel -> ..` é obrigatório para o host enxergar
`features.rpc` e `features.gui`. O script `scripts/link-self.mjs` recria o link
e roda no `postinstall`.

## Home

A aba abre no estilo painel de bordo:

- KPIs 2x2: Execuções (total, únicas e share em 1 chamada), Erros (erros, loops e truncadas), Mediana de comandos por execução da sessão inteira (`medianCalls` no SQL) e Máx chamadas da execução com mais chamadas da sessão (`maxCalls` no SQL).
- Alerta de loops clicável: mostra a execução com mais loops e abre/foca a própria linha, rolando a fita até ela.
- Gráfico cronológico de duração por fase com barras clicáveis e legenda.
- Fita recente em lista virtual (`ui.virtualList` + `scrollToIndex`), com filtros todas / 1 chamada / erros, pausar, atualizar e métricas.
- Detalhe inline no estreito (card abaixo da linha selecionada) e master-detail a partir de 840 px, com abas script/saída, banner de erro, fechar, expandir, métricas e triagem.
- Subagentes diretos recolhíveis e estados de carregando, pausado, erro de leitura e sessão vazia.

## Leitura

`inspect` abre o banco com `{ readonly: true }`, aplica `PRAGMA query_only = ON`
e fecha a conexão ao fim. Não há `INSERT`, `UPDATE`, `DELETE`, `CREATE` ou
transação de escrita no código.

## Triagem

No detalhe de uma execução, uma bolha de 52 px com contador abre a folha
`triagem`, um diálogo do host com botão `Fechar`, mensagem de contexto da
execução, chips de sugestão sempre disponíveis, cartão de issue com abrir no
GitHub e copiar, e campo de envio; o especialista lê o dossiê
do execute: sessão, agente, chamadas, loops, paralelo, gate, bytes, duração,
status, ferramentas, script de até 4 KB e saída de até 2 KB, sempre com corte
explícito. O contexto da sessão inclui totais, taxa de chamada única, média e
faixa da execução.

O especialista responde dúvidas com base no dossiê e, quando o assunto é pedido,
devolve uma issue com título, corpo markdown e label. O dossiê abre com os fatos
imutáveis de `chamadas` e `ferramentas`; o prompt proíbe contradizer esses
números e manda corrigir a pergunta quando ela cita outro valor. O botão
`abrir issue` usa `System.OpenExternal` para abrir
`nevesbruno/opencode-codemode-blackbox/issues/new` com a issue pronta, truncada para
caber em 7 KB. Nenhuma chave é registrada em log.

As respostas passam por um renderizador próprio: `parseMarkdown` separa blocos e
`parseInline` separa negrito, itálico, código e links, e a GUI monta nós
`ui.rich`/`ui.code` sem HTML cru. A faixa de fatos logo abaixo do cabeçalho
mostra chamadas, ferramentas, duração, saída, portão e status lidos do run, com
cor por fase. A paleta por fase colore filetes, ticks e selos: descobrir em aço,
alterar em violeta, validar em âmbar, erro em rosa-vermelho e neutro em cinza.

## Métricas

O botão `métricas` abre um diálogo modal do host com quatro abas:
Resumo (execuções, chamadas, erros, duração, saída, paralelo/gate),
Gráfico (métrica selecionável entre chamadas, duração e saída, com barras
clicáveis), Distribuição (buckets 1, 2 a 3, 4 a 10, 11 ou mais) e Execuções.
Clicar numa barra ou linha abre o drilldown com `voltar para métricas`, fatos,
abas script/saída e `expandir`.

O detalhe da execução (botão `expandir`) é um diálogo modal do host com
cabeçalho, fatos, abas script/saída, ações de métricas/triagem e botão
`Fechar` ligado a `Dialog.Close`.

## Seminário

Cada resposta bem-sucedida do especialista acrescenta uma linha em
`~/.local/share/opencode/codemode-insights.jsonl`, com sessão, run, pergunta,
resposta e issue resumida. O arquivo rotaciona para `.1` ao passar de 2 MB e
falha de escrita não afeta a resposta.

`bun scripts/seminar.ts` lê as últimas duas semanas do JSONL e o banco em modo
somente leitura, compara os últimos 7 dias com os 7 anteriores por agente e grava
`docs/seminar/AAAA-MM-DD.md`. Sem insights, a análise cai para os scripts do
banco. O relatório é sugestão e não altera contrato, guard nem config.

A conversa fica presa à execução: reabrir mantém o histórico e trocar de execução
limpa a conversa. O cliente mantém o resumo e as 8 mensagens mais recentes, e o
servidor resume o excedente quando o histórico passa de 12 mensagens.


## Documentação do código

- `README.md` (seção Estrutura): mapa dos módulos de servidor, GUI e testes.
- [`docs/gui-migration.md`](docs/gui-migration.md): migração da GUI e contrato do plugin.
- [`docs/harness-log.md`](docs/harness-log.md): registro de decisões e execuções do harness.

O processo de colaboração exige escrita de documentação: toda mudança de
comportamento ou API atualiza `README.md`, `docs/` e `CHANGELOG.md` no mesmo PR.

## Colaboração

Contribuições seguem o [CONTRIBUTING.md](CONTRIBUTING.md) e o
[código de conduta](https://www.contributor-covenant.org/pt-br/version/2/1/code_of_conduct/).

## Licença

Projeto sob a [licença MIT](LICENSE). Copyright (c) 2026 Bruno Neves.
