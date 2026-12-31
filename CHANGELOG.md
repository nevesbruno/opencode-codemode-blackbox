# Changelog

## [0.8.19] - 2026-12-30

### Fixed
- Ponto em foco do grafico permanece selecionado ao tirar o ponteiro, mantendo o inspetor e o botao de abrir execucao clicaveis.

## [0.8.18] - 2026-12-30

### Fixed
- Interacao com o grafico de Analise passou a ler o indice do ponto no formato atual do evento, fazendo o inspetor mostrar a execucao e o botao de abrir execucao.
- Eixo X do grafico usa no maximo 6 horarios curtos (HH:MM), sem sobreposicao nem corte.

## [0.8.17] - 2026-12-29

### Fixed
- Texto da Triagem ganhou mais respiro: entrelinha 1.55 no corpo, espaco extra entre paragrafos e itens de lista, titulos com entrelinha e margem propria, e padding maior no corpo e nas respostas.

## [0.8.16] - 2026-12-29

### Fixed
- Chamada ao DeepSeek tenta de novo uma vez em resposta vazia, erro 429/5xx ou falha de rede, informa erro devolvido no corpo e usa reasoning_content quando o content vem vazio.
- Reenviar a mesma pergunta apos erro reaproveita a mensagem do usuario em vez de duplicar; botoes de sugestao ficam desabilitados enquanto a resposta chega.

## [0.8.15] - 2026-12-29

### Fixed
- Trechos inline no markdown compacto nao recebem mais a propriedade mono, garantindo que identificadores como funcoes e nomes de arquivo usem a mesma fonte do corpo da Triagem.

## [0.8.14] - 2026-12-29

### Changed
- Removido o polling periodico do painel: atualizacao agora vem dos eventos da sessao filtrados, da carga ao focar, do botao atualizar, da retomada apos pausa e de um refresh unico ao fechar dialogo (eventos ficam suspensos enquanto a modal esta aberta).

## [0.8.13] - 2026-12-29

### Added
- Historico da Triagem fica gravado por execucao no Store do app, sobrevive ao fechamento da modal e a reabertura, com teto de 30 execucoes e 60 mensagens.
### Changed
- Atualizacao do painel passa a escutar eventos da sessao (session.updated, message.updated, session.idle e session.status) filtrados pela sessao aberta, com debounce curto; o polling de 2s vira reconciliacao de 15s e carga imediata ao focar.

## [0.8.12] - 2026-12-29

### Fixed
- Trechos entre crases no texto da Triagem deixam de usar fonte monoespacada e seguem a mesma fonte do corpo, com peso medio e cor mais forte.

## [0.8.11] - 2026-12-29

### Fixed
- Assinaturas de eventos de sessao agora sao criadas ao focar o painel e desconectadas ao fechar; estado da sessao e historico sao liberados quando painel ou dialogo fecham, sem acumular conexoes nem dados entre sessoes.
- Carregamentos sem mudanca real nao incrementam mais o estado nem forcam re-render do painel a cada ciclo.
- Corpo da Triagem ganhou respiro lateral e vertical, com margem interna tambem nas respostas do especialista.

## [0.8.10] - 2026-12-29

### Fixed
- Polling e eventos de sessao pausam enquanto um dialogo esta aberto, eliminando re-render a cada 2s e o atraso em botoes e digitacao.
- Texto da Triagem quebra corretamente dentro da largura da modal e titulos do markdown usam o mesmo tamanho e fonte do restante da interface.

## [0.8.9] - 2026-12-29

### Fixed
- Botoes de sugestao da Triagem agora preenchem e enviam a pergunta automaticamente.

## [0.8.8] - 2026-12-29

### Fixed
- Triagem, Metricas e Detalhe agora tem altura minima no corpo rolavel, evitando janela esmagada e fatos cortados em telas baixas.
- Fatos da Triagem ficam compactos para caber em uma linha na largura da modal.

## [0.8.7] - 2026-12-29

### Changed
- Metricas agora tem abas Resumo, Analise e Execucoes; Analise junta grafico de linha com media movel, distribuicoes clicaveis, composicao por fase e lista, com recorte conectado e escopo sessao inteira ou so o recorte.
- Cards, sinais, faixas, fases e fatos das execucoes sao clicaveis e abrem analise, recorte ou dossie com a execucao destacada.
- Detalhe, dossie e Triagem seguem o layout novo: faixa de fase, status, fatos clicaveis, paineis de script e saida com copiar, e acoes diretas.

## [0.8.6] - 2026-12-28

### Added
- Card Max chamadas clicavel: tocar nele abre e rola a fita ate a execucao com mais chamadas da sessao.

## [0.8.5] - 2026-12-28

### Fixed
- Home mostra faixa vermelha de erro com a execucao afetada e botao ver execucao quando os totais apontam erro.
- Fita carrega ate 200 execucoes (limite do RPC), fazendo o alerta de loop aparecer quando a execucao em loop esta na sessao.
- Quando o loop nao esta na fita carregada, a home mostra faixa resumida do total da sessao.

## [0.8.4] - 2026-12-28

### Fixed
- Detector de loop ignora strings, templates e comentarios: edit/write de codigo com for dentro do texto nao conta mais como loop.
- Alerta de loops usa o run com mais loops e a contagem da propria execucao que ele abre, batendo com a linha.

## [0.8.3] - 2026-12-28

### Fixed
- Detalhe inline virou linha propria na lista virtual: ao clicar em ver execucao a linha da execucao fica inteira visivel em vez de cortada no topo.

## [0.8.2] - 2026-12-28

### Changed
- KPI de Tempo substituido por Mediana de comandos por execucao da sessao.
- KPI de Saida substituido pelo numero de chamadas da execucao com mais chamadas da sessao.
- Totais calculam medianCalls e maxCalls no SQL da sessao inteira.

## [0.8.1] - 2026-12-28

### Fixed
- Clicar em ver execucao no alerta de loops (e nas barras do grafico) rola a fita automaticamente ate a execucao correspondente, com lista virtual e scrollToIndex.

## [0.8.0] - 2026-12-28

### Added
- Home e fluxos do Blackbox alinhados ao prototipo aprovado: detalhe inline em card com abas script/saida, fechar e banner de erro.
- Metricas em 4 abas (Resumo, Grafico, Distribuicao, Execucoes) com selecao de metrica, barras clicaveis, buckets e drilldown com voltar.
- Triagem com contexto inicial da execucao, chips de sugestao, cartao de issue com abrir no GitHub e copiar, e botao Fechar.
- Dialogo de detalhe com abas, acoes e Fechar explicito; subagentes recolhiveis e estados de carga, pausa, erro e sessao vazia.

## [0.7.0] - 2026-12-27

### Added
- Home do Blackbox em estilo painel de bordo: KPIs de execucoes, erros, tempo e saida, alerta de loops, grafico cronologico de duracao por fase e fita recente com filtros.
- Detalhe da execucao em dialogo modal do host com titulo, borda e botao Fechar explicitos.

### Fixed
- Manifest do plugin movido para plugin.toml na raiz, que e onde o desktop procura a GUI.
- Janela auxiliar run-detail removida; capability windows removida.

## [0.6.4] - 2026-12-27

### Fixed
- Remove entrada duplicada do Blackbox no menu do painel: o painel já entra pelo lançador padrão, então o item extra em `session.panel` saiu.



## 0.6.3

- GUI desembrulha o envelope `output` das respostas RPC de `inspect` e `chat`, então `runs`, `selected`, `expanded`, `metricRun` e `reply` deixam de ficar undefined.
- `visibleRuns` aceita lista ausente e devolve lista vazia; testes cobrem o normalizador e esse caso.

## 0.6.2

- GUI compatível com o sandbox do desktop: `format.ts` sem `Intl` e sem `toLocale`, com agrupamento pt-BR, notação compacta e relógio implementados localmente.
- Teste estático barra globais ausentes no psychoscript em `gui/**/*.ts`; formatação coberta com valores exatos.

## 0.6.1

- Seminário conta só execuções com `state.status = completed`; abortos ficam fora das métricas e aparecem em uma linha própria quando existem.

## 0.6.0

- GUI migrada do bundle Electron `.cjs` para o contrato de GUI plugin 1.22: `gui/plugin.toml` + `gui/init.ts`, carregados direto pelo desktop.
- `@opencode/plugin` atualizado para 2.6.5; Vite, Solid e o bundle `dist/gui-experimental.cjs` removidos.
- Telas portadas: painel com fita de fases, métricas com drill-down, detalhe em janela, triagem com selos e cartão de issue.
- Lista empilhada abaixo de 840 e master-detail a partir de 840; escala tipográfica e paleta por fase preservadas.
- RPC do servidor inalterado, chamado pela GUI via `Server.RpcAsync`.
- Preview Vite removido; validação por schema do `plugin.toml` e typecheck contra os tipos do contrato.
- Testes novos para o parser de markdown e o modelo da GUI; 43 testes verdes.

## 0.5.0

- "edição sem gate" conta todo script com edit, write ou apply_patch sem teste com `exitCode`, de 1 a N chamadas, inclusive na notação `tools["edit"]`.
- Remove "duas chamadas sequenciais": mede latência intra-script, não round-trip de modelo, e não infere dependência nem estado.
- Padrão dominante exige pelo menos 3 ocorrências.

## 0.4.2

- Captura de insights em `codemode-insights.jsonl`, com rotação em 2 MB e falha de escrita isolada.
- Seminário periódico em `scripts/seminar.ts`, com métricas por família, baldes fixos e fallback para scripts.
- `docs/harness-log.md` e relatório real em `docs/seminar`.

## 0.4.1

- Faixa de fatos de 32px na folha, lida do run: chamadas, ferramentas, duração e portão.
- Prompt força lista em todas as seções, nomes de ferramenta em código inline e no máximo 3 frases.
- Tipografia da resposta em 16/14,5, fade de 16px no rodapé e folha de 348x480 em 380 com cabeçalho de uma linha.

## 0.4.0

- Renderizador de markdown próprio, sem HTML cru: títulos, negrito, itálico, código, listas, citação e links.
- Folha 440x560 em 785 e 300x480 em 380, expandir para 92% e voltar, véu de 20% atrás.
- Paleta por fase no painel inteiro: chips, badges, selos, ticks e traços de métrica.
- Prompt do especialista em seções curtas, com capturas finais de resposta real.
- Testes de markdown e verificação visual `final14`.

## 0.3.2

- Corrige o RPC de triagem que devolvia 500 quando nao havia resumo de conversa.

## 0.3.1

- Dossiê com bloco de fatos imutáveis para chamadas e ferramentas.
- Prompt corrige números divergentes da pergunta e não contradiz o dossiê.
- Caminho de captura real no preview, mantendo o mock apenas nos testes.

## 0.3.0

- Triagem em bolha flutuante no detalhe, com folha arrastável de 380x520.
- Detalhe ocupa a largura toda; conversa em memória por execução.
- Escape em três níveis, foco de ida e volta, Enter e Shift+Enter.
- Posição da folha limitada ao painel e ao cabeçalho do overlay.

## 0.2.0

- Triagem por execução no detalhe, com especialista DeepSeek e dossiê readonly.
- RPC `chat` com histórico resumido, timeout de 30 s e retorno estruturado.
- Issues prontas para GitHub com labels `feature`, `correcao`, `bug` e `triagem`.
- Overlay interno no painel, sem depender do diálogo do host.
- Ajuste de escala ao host, fita, rodapé e linha.

## 0.1.0

- Versão inicial do painel Blackbox.
- RPC `inspect`, leitura readonly e painel lateral.
