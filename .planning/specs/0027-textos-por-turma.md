# Spec 0027 — Textos de cada turma (sem "Unifacvest" nas turmas da plataforma)

Só na branch `plataforma`. A turma padrão (e o t1, que não recebe esta branch) mantém os textos originais.

- `/auth/options` → `cohort.is_default`. `CohortPolicy` ganha `isDefault` e `siteUrl` (`https://<slug>.<TENANT_BASE_DOMAIN>`, null na padrão).
- E-mails (código de acesso, aviso de troca de senha, avisos, resumo diário) e o nome da agenda (.ics) usam o nome da turma
  (`mailLabel`); links nos e-mails, link da agenda e links de envio/baixa de arquivos (armazenamento local) usam o endereço da
  turma (`forCohort`). Antes, o envio de arquivo numa turma `*.plataforma` apontava para outro endereço (bloqueado pelo navegador).
- Central de ajuda: `localizeHelp` troca o domínio do e-mail, o nome da faculdade e "servidor próprio da turma".
- Aviso de privacidade nas turmas da plataforma: controladora = a turma (representada pela administração da turma); operador = MemoryMed.
  **Rascunho, precisa de revisão jurídica antes de uso real.** Mesma `TERMS_VERSION`.
- Aba do navegador: título `<turma> · MemoryMed` e ícone = logo da turma ou iniciais (SVG gerado). `index.html` e manifesto da
  branch plataforma passam a "MemoryMed". Ícones do app instalado (PWA) continuam os da turma 1 — pendente.
- Dica do Drive em materiais e e-mail do modo de testes sem "Unifacvest".

## Ícone do app (pedido do Willen, 15/12)
- Ícone MemoryMed: monograma "M" desenhado como linha de batimento (dourado sobre verde), em `public/memorymed-*.png`
  (192, 512, maskable 192/512, apple-touch 180).
- `GET /cohort/manifest`: manifesto da turma do endereço (nome, cor, ícone MemoryMed); a turma padrão mantém nome e brasão.
  O site troca o `<link rel="manifest">`, o apple-touch-icon e o título do app no iPhone ao carregar.
