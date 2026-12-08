# Épico 0001 — Qualidade de vida

> Aprovado em 08/12/2026. Ordem definida por dependência: cada parte é publicada sozinha (`git push origin main`).
> Decisões do usuário (08/12): todas as ideias entram; e-mail só sai se quem publicou marcou **e** o aluno não desligou
> aquele tipo; push segue só a escolha do aluno; agenda começa na visão **semanal**.

| # | Spec | Conteúdo | Depende de | Status |
|---|---|---|---|---|
| 1 | `0008` | **Configurações** (tela + preferências salvas na conta), **modo claro/escuro/automático**, **tamanho do texto** | — | ✅ publicado 08/12 |
| 2 | `0009` | **Materiais por disciplina**: categorias, editar, **upload de arquivos pequenos** (≤ 10 MB, Supabase Storage); livros e arquivos grandes continuam por link do Drive | — | ✅ publicado 08/12 (upload liga com as chaves no Render) |
| 3 | `0010` | **Agenda**: visões Lista / Dia / Semana / Mês, **filtro por disciplina**, **busca** (provas, tarefas, materiais) | 0008 (visão padrão) | ✅ publicado 08/12 |
| 4 | `0011` | **Edição segura**: **desfazer** ao apagar, **histórico de alterações**, **duplicar** prova/evento/tarefa | 0007 | ✅ publicado 08/12 |
| 5 | `0012` | **App instalável (PWA)**: manifesto, instalar, **funciona sem internet** (consulta), aviso de nova versão, **contador no ícone** | — | ✅ publicado 08/12 |
| 6 | `0013` | **Push** + **canais por tipo de aviso** (site/e-mail/push), **silêncio noturno**, **lembretes à escolha**, **resumo diário** | 0008, 0012 | ✅ feito |

Pré-requisito de operação (do usuário): **UptimeRobot** no `/health` — sem ele a API do Render dorme e lembretes,
e-mails, push e resumo diário atrasam.

Segredos novos (o usuário cadastra no Render; nunca no git nem no chat):
- 0009: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
- 0013: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (gerados localmente por script).
