## 0.3.2
- Corrige o RPC de triagem que devolvia 500 quando nao havia resumo de conversa.

# Changelog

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
