# Blackbox

Painel lateral do OpenCode Desktop para observar o uso do Code Mode por sessão.

- Lê o SQLite em modo somente leitura, sem coletor e sem escrita.
- Polling de 2 s só enquanto o painel está montado e não pausado.
- RPC `codemode-panel.inspect`, com script e saída completos para o detalhe.
- RPC `codemode-panel.chat`, especialista por execução com dossiê readonly e issues.
- Aba `Blackbox` em `side`, 380 px, com comando e item no menu `+`.

## Estrutura

- `src/inspect.ts`: consulta SQLite readonly e agrega a sessão inteira.
- `src/rpc.ts` e `src/index.ts`: contrato e registro do RPC.
- `src/gui.tsx`: registra `Panel`, `Command`, `MenuItem` e `Style`.
- `src/gui/`: componentes Solid, fita de ticks, CSS e formatadores.
- `preview/`: app Vite separado, alimentado por `preview/fixture.json`.

## Build

```bash
bun run build
bun run preview
```

O bundle do painel sai em `dist/gui-experimental.cjs`. O preview sai em
`preview/dist/index.html` como HTML único, para abrir em `file://`, e aceita
`?theme=dark|light`, `?mode=data|expanded|empty|loading|error` e
`?width=380|420`. Os dois scripts usam `--configLoader runner`; o esbuild
padrão lê o `package.json` pai, que está inválido fora deste pacote.

## Auto-referência do pacote

O resolvedor de plugin local do SDK usa `name/subpath`. O link
`node_modules/codemode-panel -> ..` é obrigatório para o host enxergar
`features.rpc` e `features.gui`. O script `scripts/link-self.mjs` recria o link
e roda no `postinstall`.

## Leitura

`inspect` abre o banco com `{ readonly: true }`, aplica `PRAGMA query_only = ON`
e fecha a conexão ao fim. Não há `INSERT`, `UPDATE`, `DELETE`, `CREATE` ou
transação de escrita no código.

## Triagem

No detalhe de uma execução, uma bolha de 52 px no canto inferior direito abre a folha `triagem`, que conversa com um especialista que lê o dossiê do execute: sessão, agente, chamadas, loops, paralelo, gate, bytes, duração, status, ferramentas, script de até 4 KB e saída de até 2 KB, sempre com corte explícito. O contexto da sessão inclui totais, taxa de chamada única, média e faixa da execução.

O especialista responde dúvidas com base no dossiê e, quando o assunto é pedido, devolve uma issue com título, corpo markdown e label. O dossiê abre com os fatos imutáveis de `chamadas` e `ferramentas`; o prompt proíbe contradizer esses números e manda corrigir a pergunta quando ela cita outro valor. O botão `abrir issue` usa `ctx.system.openExternal` para abrir `nevesbruno/codemode-blackbox/issues/new` com a issue pronta, truncada para caber em 7 KB. Nenhuma chave é registrada em log.

As respostas passam por um renderizador próprio que escapa HTML antes de formatar títulos, negrito, itálico, código inline e em bloco, listas, citação e links. A folha mede 440x560 no painel de 785 e 348x480 em 380, arrasta, expande para 92% do painel e volta à posição anterior. Uma faixa de 32px logo abaixo do cabeçalho mostra chamadas, ferramentas, duração e portão lidos do run, com cor por fase, para o especialista não repetir números. A paleta por fase colore chips, badges, selos, ticks e filetes: descobrir em aço, alterar em violeta, validar em âmbar, erro em rosa-vermelho e neutro em cinza.

## Seminário

Cada resposta bem-sucedida do especialista acrescenta uma linha em `~/.local/share/opencode/codemode-insights.jsonl`, com sessão, run, pergunta, resposta e issue resumida. O arquivo rotaciona para `.1` ao passar de 2 MB e falha de escrita não afeta a resposta.

`bun scripts/seminar.ts` lê as últimas duas semanas do JSONL e o banco em modo somente leitura, compara os últimos 7 dias com os 7 anteriores por agente e grava `docs/seminar/AAAA-MM-DD.md`. Sem insights, a análise cai para os scripts do banco. O relatório é sugestão e não altera contrato, guard nem config.

A conversa fica presa ao detalhe e à execução: recolher a folha devolve a bolha com o contador, reabrir mantém o histórico e trocar de execução limpa a conversa. A folha é arrastável pela alça, fica dentro do painel e nunca cobre o fechamento do overlay. Escape fecha a folha, depois o detalhe, depois o overlay. O cliente mantém o resumo e as 8 mensagens mais recentes, e o servidor resume o excedente quando o histórico passa de 12 mensagens.
