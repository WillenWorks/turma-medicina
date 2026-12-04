# Spec 0003 — Tarefas, diário de aula, materiais e painel do admin

> Status: aprovado ("pode seguir nessa ordem", 04/12/2026) · Depende de: 0001, 0002

## 1. Tarefas (pendências)
- Publicam: admin, líder, vice. Campos: título, detalhes, prazo (opcional), disciplina, turma (público) e,
  opcionalmente, a **aula de origem** ("pendência passada na aula de Anatomia de 09/12").
- Cada aluno marca **feito / não feito** só para si. Todos veem o progresso anônimo: "18 de 51 concluíram".
- Visibilidade igual à da agenda: aluno vê tarefas da sua turma/subturma e do período inteiro.
- Telas: **Tarefas** (nova aba; Turma passa para "Mais"), bloco de pendências no **Hoje**, e na página da aula.

## 2. Diário de aula ("o que foi feito hoje")
- Um texto por aula (ocorrência), editável por admin/líder/vice; mostra quem atualizou e quando.
- Aparece na página da aula e na **página da disciplina** (linha do tempo de todas as aulas).

## 3. Materiais
- Links (Google Drive, artigos, vídeos) presos a uma disciplina e, opcionalmente, a uma aula ou tarefa.
- Link do Drive é reconhecido (arquivo ou pasta) e ganha ícone próprio.
- **Upload direto para o Drive pelo site** fica para quando o projeto Google Cloud existir (mesma credencial do login,
  escopo `drive.file`): o arquivo vai para a pasta do admin e só alunos logados baixam.

## 4. Painel do admin
- **Pedidos de acesso**: ver quem pediu, a matrícula informada e o aluno correspondente; aprovar (vincula) ou recusar.
  Se a matrícula já estiver vinculada a outra conta, o admin precisa confirmar a troca.
- **Usuários**: mudar papel (aluno, vice, líder, admin), desvincular matrícula, encerrar sessões.
  Proteções: ninguém rebaixa a si mesmo e o sistema nunca fica sem admin.
- **Alunos**: quem do relatório já entrou e quem ainda não.
- Os e-mails no `.env` continuam valendo como "papel garantido" a cada login (servem para recuperar o acesso).

## 5. Fora do escopo agora
Comentários (Fase 2), notificações, upload direto ao Drive (aguarda Google Cloud).
