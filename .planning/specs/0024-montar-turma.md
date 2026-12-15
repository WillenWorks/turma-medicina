# 0024 — Montar a turma pelo site (disciplinas e alunos)

> Só na branch `plataforma`. Status: **em implementação (15/12/2026)**, pedido do Willen ("pode iniciar próximo passo").
> Turma nova (spec 0023) nasce só com período e subturmas; o t1 usa seed + script de terminal, que a plataforma não tem.

## O que já existia
- Grade semanal editável pelo site (`/grade`, `schedule/slots/*`, spec 0002) e professores com vínculos (spec 0021).
- Faltava: **disciplinas** (só pelo seed) e **alunos** (só `import-students.ts` no terminal da VPS).

## Disciplinas (liderança: `canPublish`)
- `POST /disciplines/create|update?id|delete?id` no período atual. Campos: código (`^[A-Z0-9][A-Z0-9-]{0,15}$`, único no
  período), nome (até 120), nome curto (até 24; padrão = 1ª palavra do nome), cor (`#rrggbb`; padrão = próxima da
  paleta). Excluir = soft delete; a grade e os vínculos de professor dessa disciplina deixam de aparecer.

## Alunos: importar planilha (liderança)
- Entrada: texto CSV (`,` ou `;`) ou colado direto do Excel/Google Planilhas (tabulação), com cabeçalho. Colunas
  reconhecidas (sem acento, minúsculas): `codigo`|`matricula`, `nome`, `turma`, `subturma`, `situacao` (padrão
  CURSANDO). Até 400 linhas.
- `POST /students/import/preview` → linha a linha: `novo`, `atualizar` ou `erro` (+ motivos: sem código/nome, código
  repetido no arquivo, turma/subturma que não existe). Nada é gravado.
- `POST /students/import/apply` → recalcula; com qualquer `erro` recusa tudo. Grava como o script do terminal: aluno por
  código (cria ou atualiza nome/situação) e turma/subturma refletem a última importação (divisões ficam).
- Dado pessoal: só nome, matrícula, turma e situação (mesmo do t1). Nada é guardado do arquivo além disso.

## Telas
- *Mais → Gestão da turma → Montar a turma* (`/turma/montar`): disciplinas (lista, nova, editar, excluir) e
  importação (colar ou escolher arquivo .csv/.txt → prévia → confirmar). Link para a grade.

## Testes
- Regras puras: separador, cabeçalhos, validação de linha, duplicados; código/cor/nome curto da disciplina.
- Integração: liderança cria disciplina na turma nova (fica nela, RLS); aluno comum recebe 403; prévia não grava;
  aplicar cria/atualiza e liga às subturmas; arquivo com erro não grava nada.
