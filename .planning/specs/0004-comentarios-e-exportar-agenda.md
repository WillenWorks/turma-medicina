# Spec 0004 — Comentários e exportação da agenda (.ics)

> Status: aprovado ("vai direto pra fase 2", 04/12/2026) · Depende de: 0001–0003

## 1. Comentários
- Onde: **aulas** (página da aula), **tarefas** e **eventos da turma** (provas, trabalhos).
  Compromissos pessoais não têm comentários.
- Quem: qualquer aluno ativo comenta o que consegue ver (tarefa de outra turma não).
- Autor edita ou apaga o próprio comentário; admin/líder/vice apagam qualquer um (moderação).
- Lista simples (sem respostas aninhadas), mais antigos primeiro, até 2.000 caracteres, limite de 20 comentários/minuto por pessoa.
- Na página da aula, comentários novos aparecem ao vivo (mesmo canal em tempo real dos grupos).
- Cartões de tarefa mostram a contagem ("3 comentários") e abrem a conversa ali mesmo.

## 2. Exportar agenda (.ics)
- **Baixar arquivo**: próximos 4 meses da *minha* agenda (aulas da minha subturma, eventos, prazos de tarefas
  pendentes e compromissos pessoais). Importa no Google Agenda, Apple Calendar ou Outlook.
- **Link de assinatura** (atualiza sozinho): endereço secreto por usuário; gerar um novo invalida o anterior.
  Só funciona quando o site estiver publicado na internet (o Google Agenda busca o link pelos servidores dele).
- Aulas canceladas saem como `CANCELLED`; Área Verde é opcional (padrão: fora).
- Horários em UTC no arquivo (o calendário converte para o fuso de cada um).
