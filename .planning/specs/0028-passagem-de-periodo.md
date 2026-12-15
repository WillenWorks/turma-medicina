# Spec 0028 — Passagem de período

Só na branch `plataforma`. Último item da etapa 2 (onboarding) do plano de produto.

## Regras
- Só o **admin da turma**: Mais → Gestão da turma → Montar a turma → "Passar para o próximo período".
- `GET /terms/overview`: período atual, sugestão do próximo (`Nº período`, número + 1) e o que vai junto (turmas/subturmas, alunos cursando, disciplinas).
- `POST /terms/advance` `{ current_term_id, label, starts_on, copy_disciplines }`, numa transação:
  - o período atual deixa de ser o atual e ganha `ends_on` = dia anterior ao início do novo (se ainda não tinha);
  - cria o novo período (atual) e copia a árvore de grupos (raiz vira `P<n>`, os outros códigos se mantêm);
  - copia quem está em cada grupo, **só alunos CURSANDO**;
  - com `copy_disciplines`: copia disciplinas e professores ligados (sem horários) e as divisões ligadas a elas; sem isso, divisões ligadas a disciplina não são copiadas;
  - grade semanal começa vazia.
- Validação: rótulo 2–60, data válida e depois do início do período atual, até o 16º período.
- `current_term_id` diferente do atual → 409 (duas abas / clique duplo).
- Nada é apagado: o período anterior fica guardado; o que era dele sai da tela dos alunos porque tudo lê o período atual. Murais seguem a regra de 6 meses após o fim.

## Testes
- `term-rules.test.ts`; `integration/terms.int.test.ts` (só admin, data anterior recusada, cópia de grupos/alunos/disciplinas/professores/divisão, aluno vê só o período novo, 409 na segunda vez).
