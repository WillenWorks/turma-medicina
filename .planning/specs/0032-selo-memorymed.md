# 0032 — Selo MemoryMed (ícone claro e escuro)

> Pedido do Willen (16/12/2026): trocar o ícone "M" em linha de batimento pelo selo escolhido (prévias E1 e E2):
> asas que formam o M, bastão de Asclépio com uma serpente e livro aberto, num medalhão com "MEMORYMED" em volta.

## Regras
- Duas versões do mesmo desenho: **claro** (pergaminho e verde-escuro) e **escuro** (esmeralda e dourado metálico).
- Turma que não é a padrão e ainda não enviou logo: o brasão do app e o ícone da aba mostram o selo do **modo do site**
  (classe `dark` no `<html>`, que segue a aparência escolhida pelo aluno) e trocam na hora quando o modo muda.
  Substitui as iniciais da spec 0026. Turma com logo continua com o logo; a turma padrão mantém o brasão original.
- App instalado (manifesto, ícone do iPhone): usa o selo escuro, porque o ícone instalado não acompanha o modo.
- Site memorymed.cloud: favicon e logo do cabeçalho seguem `prefers-color-scheme`; imagem de compartilhamento (og.png)
  com o selo escuro.

## Arquivos
- Fonte vetorial em `docs/marca/memorymed-selo-{claro,escuro}.svg`.
- `apps/web/public` e `deploy/site`: `memorymed-selo-{claro,escuro}-{64,192}.png` (selo recortado, fundo transparente);
  `memorymed-{192,512}.png`, `memorymed-maskable-*.png` e `memorymed-apple-touch.png` agora com o selo escuro.
