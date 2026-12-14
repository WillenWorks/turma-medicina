# 0021 — Contatos dos professores

> Status: aprovado em 14/12/2026 (pedido do Willen: "eu, a líder e a vice consigam vincular e-mail e WhatsApp a um
> professor, e o professor à disciplina"; botões de ação com mensagem pronta; "fácil de encontrar").

## Objetivo
Cada professor ganha **e-mails** (um ou mais) e **WhatsApp**, e pode ser ligado a **várias disciplinas** (inteira ou
só algumas turmas). O aluno fala com o professor em um toque, com a mensagem já escrita:
"Olá, professor Christiano. Sou Maria Silva e queria conversar sobre a disciplina Fisiologia Humana Integrada I."
A disciplina é a do lugar onde o aluno clicou.

## Comportamento
- **Página `/professores`** (menu lateral, Mais → Professores, botão em Disciplinas, busca do site): cartão por
  professor com disciplinas (link para cada uma), e-mails, WhatsApp e os botões. Professor com mais de uma
  disciplina: o aluno escolhe "Sobre" antes de clicar. Busca por nome ou disciplina, sem acento.
- **Botões** também em cada disciplina (lista e página) e na tela da aula (professor da grade).
- WhatsApp → `https://wa.me/<número>?text=…`; e-mail → `mailto:` com assunto = disciplina e o mesmo texto.
  Nada é enviado sozinho. Sem contato cadastrado, os botões não aparecem.
- **Tratamento** "professor"/"professora" por professor (usado na mensagem).
- **Quem edita**: `canPublish` (admin, líder, vice). Criar, editar nome/tratamento/contatos, vincular disciplinas
  (todas as turmas ou turmas específicas, ex.: A1 e B1) e remover (soft delete, tira dos vínculos).
- WhatsApp é aceito como as pessoas digitam e guardado só com dígitos + DDI (sem DDI = Brasil); e-mails em
  minúsculas, sem repetidos, até 5.

## Dados / API
- Migração `0020_professor_contacts.sql`: `professors.title`, `emails TEXT[]`, `whatsapp`, `updated_by`;
  `discipline_professors.updated_by` + índice por professor. Sem tabela nova (RLS já ligado).
- `GET /professors` (lista com contatos e disciplinas do período), `POST /professors/create`,
  `/professors/update?id=`, `/professors/disciplines/set?id=` (lista completa desejada; o servidor calcula o que
  entra e sai — `lib/professor-rules.ts`), `/professors/delete?id=`.
- `DisciplineResponse.professors[].id` e `SessionDetailResponse.professorId` para achar o contato.

## LGPD
Contato do professor é dado pessoal: só os divulgados à turma (de preferência o e-mail institucional), visível só
para quem entrou, correção/remoção a pedido. Linha nova no aviso de privacidade (sem novo aceite: não muda o que o
aluno aceita) e pergunta na Central de ajuda. Decisão do Willen (14/12): **cadastrar só e-mails @unifacvest.edu.br**,
nenhum pessoal.

## Fora
Mensagem editável pela liderança, contato de outros funcionários (coordenação, secretaria), histórico de alterações
do cadastro (fica só `updated_by`).
