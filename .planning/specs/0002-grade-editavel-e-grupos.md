# Spec 0002 — Grade editável e grupos de trabalho por aula

> Status: aprovado pelo usuário em 04/12/2026 ("pode continuar") · Depende de: spec 0001

## 1. Reorganizar a agenda pelo sistema

Quem: admin, líder e vice-líder.

| Ação | Alcance | Como funciona |
|---|---|---|
| Cancelar / restaurar uma aula | **só esta data** | Cria uma *exceção* para a ocorrência (a grade semanal não muda) |
| Mudar horário, sala ou observação de uma aula | só esta data | Exceção com hora de início/fim e sala próprias |
| Mudar **quem participa** de uma aula (ex.: "hoje A e B juntas") | só esta data | Exceção com público próprio (período, turma ou subturma) |
| Criar / editar / remover aula da grade semanal | **desta data em diante** | A linha antiga termina na véspera (`valid_until`) e nasce uma nova (`valid_from`) — o histórico fica intacto |

Modelo: `class_sessions` = uma ocorrência (aula X na data D), criada só quando algo é registrado nela
(exceção ou grupo). Sem linha → vale a grade semanal.

## 2. Grupos de trabalho por aula

Exemplo real: em Bases Celulares o aluno W ficou com A, B e C; na aula seguinte com A, D e J; hoje com 4 alunas da Turma B.

Regras:
1. Grupo pertence a **uma aula** (ocorrência). Cada aula tem seus próprios grupos.
2. **Quem pode entrar** = o público efetivo da aula: aula "todos" → 51 alunos; Turma A → 25; A1 → 13.
   Se a líder marcar "hoje A e B juntas", todos ficam disponíveis.
3. **Exclusividade**: um aluno está em no máximo **um** grupo por aula. Garantido por índice único no banco
   (dois alunos clicando ao mesmo tempo → o segundo recebe "Fulana acabou de entrar no Grupo 3").
4. **Tempo real**: a tela da aula recebe atualizações via Server-Sent Events; quem já está em grupo aparece
   indisponível sem recarregar a página.
5. **Quem cria**: qualquer aluno. Aluno cria grupo **incluindo a si mesmo**; líder/vice/admin podem montar grupos para outros.
6. **Quem edita**: membros do grupo adicionam colegas livres; qualquer membro pode sair; líder/vice/admin podem tudo.
   Aulas que já passaram ficam somente leitura para alunos (histórico).
7. **Tamanho máximo**: padrão **8** por grupo (evita alguém "travar" a turma inteira); líder/vice/admin ajustam por aula.
8. **Lembrar grupos**: na tela da aula aparece "Seu último grupo em *Bases Celulares*" com o botão
   **Recriar aqui** — copia quem ainda está livre e avisa quem não pôde entrar (já está em outro grupo ou não está nessa aula).

## 3. Fora do escopo agora

Grupos em eventos avulsos (aula extra), chat do grupo, sorteio automático de grupos (candidato à Fase 4).
