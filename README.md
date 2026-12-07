# Blackbox

Painel lateral do OpenCode Desktop para observar o uso do Code Mode por sessão.

- Lê o SQLite em modo somente leitura, sem coletor e sem escrita.
- Polling de 2 s só enquanto o painel está montado e não pausado.
- RPC `codemode-panel.inspect`, com previews curtos de script e saída.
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
