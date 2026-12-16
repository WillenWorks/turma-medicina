# Spec 0026 — Marca da turma (nome, cor e brasão)

Só na branch `plataforma` (multi-tenant). A turma 1 (t1) não muda.

## Problema
Toda turma nova aparecia com o verde e o brasão da Medicina Unifacvest 2026–2032 e com "Medicina · Unifacvest" no cabeçalho.

## Regras
- Quem muda: só o **admin da própria turma** (`POST /cohort/branding`), em Mais → Gestão da turma → Montar a turma → "Marca da turma".
- Campos (todos opcionais, só muda o que vier):
  - `display_name` 2–60 caracteres; `tagline` até 120 (vazio = sem frase);
  - `color` `#rrggbb` ou `null` (volta ao verde padrão);
  - `logo` data URL `image/png|jpeg|webp` em base64, até 200 KB, com assinatura conferida (SVG recusado: pode carregar script); `null` tira o logo.
- Guardado em `cohorts.settings` (`display_name`, `tagline`, `brand_color`, `logo`); chave `null` é removida.
- `GET /auth/options` devolve `cohort.color`, `cohort.crest` (`logo` | `default` | `initials`), `cohort.initials` e `cohort.logo_url` (`/cohort/logo?v=<sha256 12>`).
  - `default` (brasão PNG atual) só na turma padrão sem logo; outras turmas sem logo mostram as **iniciais** (duas primeiras palavras significativas; só números → os números). Desde a spec 0032, o app mostra o selo MemoryMed (claro/escuro) no lugar das iniciais.
- `GET /cohort/logo` serve os bytes do logo da turma do endereço, `Cache-Control: immutable` (a versão vai no link), `nosniff`.
- Web: a cor vira a paleta (`emerald-950…600`, `teal-500/100`, `brand`), via `<style id="cohort-brand">`. Cor clara demais é escurecida até o branco sobre o tom 600 ter contraste ≥ 4,5:1; no modo escuro o destaque é clareado até ≥ 4,5:1 sobre a superfície.
- O cabeçalho mostra o nome e a frase da turma; a turma padrão mantém "Medicina · Unifacvest · 2026–2032".
- A imagem é reduzida no aparelho para no máximo 320 px (PNG; se passar de 200 KB, WebP ou JPG).

## Testes
- `branding-rules.test.ts` (cor, logo, versão, iniciais), `web/src/lib/brand.test.ts` (paleta e contraste).
- `integration/branding.int.test.ts`: iniciais por padrão; só admin muda; nome/frase/cor nas opções; outra turma não muda; cor e SVG inválidos recusados; logo servido com o tipo certo; tirar logo e cor volta ao padrão.
