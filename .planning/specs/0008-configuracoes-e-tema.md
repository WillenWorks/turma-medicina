# Spec 0008 — Configurações, modo claro/escuro e tamanho do texto

> Status: aprovado em 08/12/2026 · Épico 0001 · Depende de: 0006

## 1. Preferências na conta
- Coluna nova `users.preferences JSONB NOT NULL DEFAULT '{}'` (migração 0011). Guarda só o que a pessoa mudou;
  os padrões ficam no código (`resolvePreferences` em `packages/shared`), então novas opções não exigem migração.
- `GET /auth/me` devolve `preferences` já resolvidas. `POST /me/preferences` recebe **parte** das preferências
  (validação zod, chaves desconhecidas recusadas) e grava a junção. `notify_email` continua funcionando até a 0013.

| Chave | Valores | Padrão | Spec |
|---|---|---|---|
| `theme` | `claro` · `escuro` · `auto` | `auto` (segue o celular) | 0008 |
| `textSize` | `normal` · `grande` · `extra` (100 % · 112,5 % · 125 %) | `normal` | 0008 |
| `agendaView` | `lista` · `dia` · `semana` · `mes` | `semana` | 0010 |
| (canais, silêncio, lembretes, resumo) | ver 0013 | | 0013 |

## 2. Tela Mais → Configurações (`/configuracoes`)
- Seções: **Aparência** (tema, tamanho do texto, com prévia imediata), **Agenda** (visão padrão — entra na 0010),
  **Notificações** (hoje: e-mail liga/desliga; vira a tabela de canais na 0013).
- Salva ao mudar (sem botão "Salvar"), com confirmação discreta ("Salvo").
- O item "Receber e-mails" sai do Perfil e vai para cá (o Perfil fica só com dados da pessoa).

## 3. Modo escuro
- Tokens semânticos no `@theme`: `--color-page` (fundo da página), `--color-surface` (cartões e campos),
  `--color-brand` (texto de destaque/títulos, hoje `emerald-800/900/950`). `bg-white` → `bg-surface`,
  `text-emerald-8xx/9xx` → `text-brand`, `bg-ivory` de página → `bg-page`.
- Classe `dark` no `<html>` redefine as variáveis: fundo esmeralda muito escuro, cartões um tom acima, texto marfim,
  dourado claro nos destaques, linhas discretas. Cabeçalho e botões primários continuam esmeralda (já são escuros).
- Contraste mínimo 4,5:1 nos textos (conferido com script nos pares principais).
- Sem "piscar": script curto no `index.html` aplica tema e tamanho salvos no `localStorage` antes do React carregar;
  depois do login, a preferência da conta prevalece e atualiza o `localStorage`. `theme-color` acompanha o tema.
- `auto` reage na hora à troca de tema do sistema (`prefers-color-scheme`).

## 4. Tamanho do texto
- `font-size` do `<html>` (o Tailwind usa `rem`, então tudo escala junto). Layout testado em 375 px com `extra`.

## Frontend Changes
- `styles.css`: tokens semânticos + bloco `.dark`; utilitários `card`, `field`, `btn-ghost` usam os tokens.
- `index.html`: script de tema/tamanho antes do bundle.
- `lib/preferences.ts` (novo): aplicar tema/tamanho, ouvir o sistema, hook `usePreferences()` com mutação otimista.
- `pages/SettingsPage.tsx` (novo) + rota `/configuracoes` + link em Mais.
- Troca de classes de cor nos componentes (mecânica, por script, revisada).

## Testes
- `resolvePreferences`: vazio → padrões; parcial mantém o resto; valores inválidos rejeitados pelo schema.
- Junção de preferências (`mergePreferences`) não apaga chaves existentes.
