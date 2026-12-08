# 0018 — Mural dos grupos

> Status: **aprovado em 08/12/2026** (termo e aviso de privacidade em versão beta).
> Decisões do usuário: mural (não chat); grupos flexíveis (de uma aula a várias semanas), sem liderança dentro
> do grupo; um mural por turma, subturma e divisão por nível (ex.: inglês); sem mural da turma inteira (já há o
> grupo do WhatsApp); mensagens guardadas até 6 meses depois do fim do grupo.

## 1. Espaços com mural
| Espaço | Quem entra | Quem cria | Duração |
|---|---|---|---|
| **Turma / subturma** (A, B, A1…B2) | Automático, pelo relatório do Unimestre | Já existem | O período letivo |
| **Divisão** (nova; ex.: Inglês — Básico/Intermediário, Inglês — Avançado) | Lista montada pela liderança (líder/vice/admin) | Liderança, em Turma → Divisões | O período letivo |
| **Grupo de estudo** (PBL e outros) | Quem cria + colegas que os membros adicionarem | **Qualquer aluno** | Livre: "só hoje", até uma data, ou sem data |

- **Divisão** é um novo tipo de turma (`class_groups.kind = 'divisao'`, opcionalmente ligada a uma disciplina).
  Como é turma de verdade, também pode ser o público de aulas e avisos (inglês por nível na agenda).
- **Grupo de estudo** (tabela nova `study_groups`): nome, disciplina (opcional), início, fim (opcional).
  Todos os membros são iguais: adicionam colegas, editam nome/data, podem sair, podem encerrar.
  Atalho na tela da aula: **"Abrir mural deste grupo"** cria o grupo de estudo com os membros do grupo da aula
  (fim padrão: o dia da aula; dá para estender).
- Sem data de fim: o grupo encerra sozinho após **60 dias sem postagens** (avisado 7 dias antes).
- Grupo encerrado: mural vira **só leitura**; tudo é **apagado de vez 6 meses depois** do fim.

## 2. Mural
- **Postagem** (texto até 4.000 caracteres, links clicáveis) + **respostas** (um nível, sem árvore).
- Qualquer membro **fixa** até 3 postagens no topo.
- Autor edita (marca "editado") e apaga a própria postagem/resposta a qualquer momento.
- **Sem fotos e arquivos** nesta versão (só texto e links — material continua em Materiais).
- Atualiza ao vivo (o mesmo canal de tempo real dos avisos) e notifica: postagem nova nos meus grupos e
  resposta à minha postagem. Nova categoria "Mural" em Configurações → Notificações (padrão: celular ligado,
  e-mail desligado) e **silenciar por grupo**.
- Limite: 10 postagens/respostas por minuto por pessoa.

## 3. Moderação (não há liderança dentro do grupo)
- Qualquer membro **denuncia** uma postagem/resposta (motivo: dado de paciente, ofensa, outro).
  Denunciada → **fica oculta na hora para todos** do grupo ("oculta para revisão"), e o autor é avisado.
- A liderança da turma (líder/vice/admin) vê **só os itens denunciados** (fila em Admin) e decide:
  restaurar ou remover. Tudo vai para o histórico (quem denunciou, quem decidiu).
- A liderança **não lê** murais de que não é membro. O servidor confere a participação em toda leitura.

## 4. LGPD e segurança
- **Termo de uso + aviso de privacidade** (página `/privacidade`), aceitos uma vez antes de usar o mural
  (versão aceita registrada; nova versão pede novo aceite). O aviso cobre o site inteiro: quem é o
  responsável, que dados guardamos e para quê, onde ficam (Supabase/EUA, Render, Vercel, Brevo), por quanto tempo,
  direitos (ver, corrigir, apagar) e como pedir.
- Regra destacada no termo e fixa no topo de cada mural: **nada que identifique paciente** (nome, foto, prontuário,
  exame, iniciais + leito…). Casos clínicos só anonimizados.
- Mensagens **não** são criptografadas de ponta a ponta (dito com clareza no aviso); ficam cifradas no disco e
  no backup (90 dias no máximo).
- **Apagar é apagar**: postagem apagada pelo autor ou removida na moderação some na hora e é **excluída de vez em
  30 dias**; grupos encerrados, 6 meses depois. (Exceção documentada à regra de soft delete: é exigência da LGPD.)
- Tabelas novas com RLS; nada de mural no cache offline do aparelho nem no service worker.

## 5. Banco (migração 0019)
`study_groups`, `study_group_members`, `wall_posts` (espaço = turma/divisão ou grupo de estudo; `parent_id` para
resposta; `pinned_at`, `edited_at`, `hidden_at`), `wall_reports`, `wall_member_states` (silenciar + "lido até"), `terms_acceptances`;
`class_groups.kind` ganha `divisao` (+ `discipline_id` opcional).

## 6. Telas
- **Menu → Grupos**: meus murais (turma, subturma, divisões, grupos de estudo ativos; encerrados recolhidos),
  com contador de novidades; "Novo grupo de estudo".
- **Mural**: aviso fixo sobre dados de pacientes, fixadas no topo, postagens com respostas, caixa de postagem,
  menu ⋯ (editar, apagar, fixar, denunciar); cabeçalho com membros, data de fim, silenciar, sair/encerrar.
- **Turma → Divisões** (liderança): criar divisão, escolher alunos.
- **Admin → Denúncias**: fila com o item, o motivo e restaurar/remover.
- `/privacidade` e o pedido de aceite no primeiro acesso ao mural.

## 7. Testes
Regras puras (quem vê/posta/modera, fim automático, prazos de exclusão, limite de fixadas) e integração
(participação conferida em toda leitura, denúncia oculta para todos, exclusão definitiva, grupo encerrado só leitura).

## 8. Decisões finais (08/12/2026)
1. **Responsável pelos dados**: o administrador do site (Willen Leolatto). O termo deixa claro que o
   **conteúdo publicado é de responsabilidade exclusiva de quem escreveu**.
2. **Excluir minha conta**: depois (fica nas pendências).
3. Termo e aviso de privacidade saem como **versão beta** (rótulo visível), revisáveis depois.

## 9. Detalhes de implementação decididos
- Notificação do mural **não leva o texto** da postagem (só "Fulana postou no mural de A2"): o que for apagado
  não sobra em avisos, e-mail nem no serviço de push.
- Turma/subturma: membros diretos em `student_groups`; o período (P1) não tem mural.
- **Importador de alunos**: hoje refaz todos os vínculos de turma do aluno — passa a mexer só em
  `turma`/`subturma`, preservando as divisões montadas pela liderança.
- Tempo real: canal `wall:<espaço>` no mesmo emissor em memória das aulas (`SessionEvents`).

## 10. Implementação (08/12/2026)
- Banco: `migrations/0019_wall.sql` (RLS em todas as tabelas novas; `class_groups.kind` aceita `divisao`; `discipline_id`).
- API: `lib/wall-rules.ts` (espaço `g:`/`s:`, fim do grupo, aviso de inatividade, prazos de exclusão, fixadas, oculta),
  `repositories/wall-repository.ts`, `repositories/division-repository.ts`, `managers/wall-manager.ts`
  (`TERMS_VERSION = '2026-12-beta'`, rotina a cada 6 h), `routes/wall.ts` (`/walls*`, `/study-groups/*`,
  `/admin/wall-reports*`, `/divisions*`; respostas `Cache-Control: no-store`; 10 postagens/min).
- Avisos: categoria **Mural** (`wall_post`, `wall_reply`, `wall_moderation`, `wall_group`; padrão celular sim, e-mail não);
  `NotificationManager.notifyLeadership` para denúncia nova.
- Site: `/grupos`, `/grupos/mural?space=`, `/turma/divisoes`, `/admin/denuncias`, `/privacidade` (pública),
  atalho na aula, Mais → Grupos; código curto da divisão (aparece como "Turma {código}" na agenda).
- Testes: `test/wall-rules.test.ts` (9) e `test/integration/wall.int.test.ts` (11: participação em toda leitura,
  termo, silenciar, aviso sem texto, autor edita/apaga, 3 fixadas, denúncia oculta + fila + remoção, grupo de estudo,
  rotina de exclusão e aviso de inatividade, divisões).
