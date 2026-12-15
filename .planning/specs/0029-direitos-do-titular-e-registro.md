# Spec 0029 — Direitos do titular (LGPD) e registro de ações

Só na branch `plataforma`. Etapa 3 do plano (LGPD), parte sem custo.

## Baixar meus dados — `GET /account/export`
- Qualquer conta ativa, em Mais → Configurações → Seus dados. Arquivo JSON (`meus-dados-AAAA-MM-DD.json`), `no-store`.
- Seções: conta, matrícula, turmas/subturmas (todos os períodos), aparelhos, notificações no celular, aceites do termo,
  pedidos de acesso, tarefas concluídas, revisões, eventos/compromissos, tarefas, diário, materiais e avisos criados,
  comentários, postagens e denúncias do mural, grupos de estudo/trabalho, notificações recebidas (500 últimas),
  histórico de alterações feitas, tentativas de login com erro.
- Nunca sai: hash de senha, tokens, endpoint/chaves de push, cohort_id.

## Excluir minha conta — `POST /account/delete { confirmation: "EXCLUIR" }`
- Único admin da turma não pode (409): passa o papel antes.
- Apaga: sessões, push, senha, aceites, falhas de login e códigos, tarefas concluídas, revisões, estado do mural,
  notificações, pedidos de acesso, compromissos pessoais, participação em grupos de estudo/trabalho.
- Comentários e postagens do mural: texto apagado + `deleted_at`.
- Conteúdo publicado para a turma (provas, tarefas, materiais, diário, avisos): fica, autor vira "Conta excluída".
- Matrícula (lista de alunos da instituição) fica, sem vínculo. Conta anonimizada (`excluida-<id>@conta.invalid`, `deleted_at`).
- O e-mail sai de `admin_emails`/`lider_emails`/`vice_lider_emails` da turma (não volta com papel).

## Registro de ações — tabela `admin_audit` (migração 0026)
- Hook `onResponse` grava ação (método + rota), alvo (`?id=`), status e quem fez; **nunca o corpo**. Rotas em `lib/audit-rules.ts`.
- Admin lê em Painel do admin → Registro de ações (`POST /admin/audit/list`, 50 por página).

## Termo
- Aviso de privacidade e Central de ajuda atualizados; `TERMS_VERSION = 2026-12-lgpd` (só na plataforma).
