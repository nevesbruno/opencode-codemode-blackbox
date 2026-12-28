# Migração da GUI do Blackbox

## Antes e depois

| Antes | Depois |
| --- | --- |
| `@opencode/plugin/gui` (Electron) com `Plugin.define` | `@opencode/plugin` 2.6.5 com `plugin.defineWindow` |
| GUI Solid em `src/gui.tsx` + `src/gui/` compilada por Vite | `gui/` carregada direto pelo desktop, sem build |
| `dist/gui-experimental.cjs` exportado em `./gui-experimental` | `plugin.toml` na raiz exportado em `./gui-experimental` |
| CSS injetado por `Style` | nós `ui.*`, tokens semânticos e `ui.hex` para a paleta por fase |
| `ctx.client.rpc(CodemodePanel)` | `Server.RpcAsync("codemode-panel", método, input)` com `server-rpc` |
| `ctx.layout.open/state` | serviço `Layout` (`OpenPanel`, `PanelState`) |
| `ctx.system.openExternal` | `System.OpenExternal` |
| `ctx.sessions.current()` | `Sessions.Routed()` |
| `Panel`, `Command` | `ctx.AddPanel`, `ctx.AddCommand` (o painel já entra pelo lançador padrão) |
| Overlay de métricas interno ao painel | `ctx.AddDialog` + `Dialog.Open` |
| Folha de triagem arrastável dentro do painel | `ctx.AddDialog` do host |
| Detalhe ocupando o painel | master-detail a partir de 840, inline abaixo da linha no estreito e diálogo modal no botão expandir |

## Contrato

- GUI: contrato `1.22`, declarado em `plugin.toml` na raiz e validado contra
  `node_modules/@opencode/plugin/gui-experimental/plugin.schema.json`.
- Servidor: RPC `codemode-panel` inalterado em `src/rpc.ts`.
- Capabilities: `server-rpc` (chamar inspect e chat). O detalhe usa diálogo modal do host.
- Store: `panel-ui` guarda filtro e pausa.

## O que não foi portado

- Arrasto da folha de triagem: o contrato 1.22 deixa posição, foco e descarte do diálogo com o host; não há API para arrastar a folha.
- Alça de expansão para 92%: substituída pelo tamanho `tall` do diálogo.
- Limitar a folha ao cabeçalho do overlay: o diálogo é da janela, não do painel.
- Animação de tween dos números: a árvore declarativa não expõe animação por frame própria; os valores atualizam direto.
- Preview Vite standalone: não é portável para a árvore declarativa; removido com `vite.config.ts` e `preview/`.
- Bundle `.cjs`: removido junto com Vite e Solid; o desktop não carrega mais o formato legado.
- Markdown em HTML: mantido `renderMarkdown` para testes e cópia, mas a GUI usa `parseMarkdown` + nós `ui.rich`/`ui.code`.

## Recarga

**Settings > Extensions > Plugins > Blackbox > Reload**, ou salvar um arquivo com o
desktop aberto em `--plugin-hot`. Reiniciar o desktop ou o serviço não é necessário.

## Equivalências que mudaram de nome

- Região: `PanelSpec.pane = "side"` e `width = 380`.
- Lista: layout empilhado abaixo de 840 pontos e master-detail a partir de 840.
- Escala tipográfica: corpo 15, meta 13, rótulo 12, herói 32, secundárias 21, código 14, título 18.
- Paleta: aço na descoberta, violeta na edição, âmbar na verificação, rosa no erro, neutro no resto.
