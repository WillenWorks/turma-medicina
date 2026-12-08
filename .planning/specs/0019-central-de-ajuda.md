# 0019 — Central de ajuda

> Status: aprovado em 08/12/2026 (pedido do usuário: "qualquer aluno possa ver como o sistema funciona", só a
> visão do aluno; "o usuário tem que estar ciente de tudo o que o sistema faz").

## Objetivo
Uma página `/ajuda` em tópicos (perguntas e respostas) com **busca textual**, escrita para o aluno: o que cada
parte do site faz, o que acontece com os dados dele, quem vê o quê e o que é automático (e-mails, push,
lembretes, resumo, exclusões). Nada de funções da liderança, exceto o que a liderança **vê/faz sobre o aluno**
(transparência).

## Comportamento
- Aberta **sem login** (link "Como funciona?" na tela de entrada) e no menu Mais → Ajuda.
- Tópicos agrupados (Entrar e conta, Agenda e aulas, Tarefas e provas, Materiais e diário, Revisar hoje,
  Avisos e notificações, Mural dos grupos, App no celular e sem internet, Privacidade e seus dados).
- Busca ignora acentos e maiúsculas, procura em pergunta e resposta, mostra quantos resultados e abre os
  encontrados; sem resultado → sugere falar com a liderança.
- Cada pergunta tem link próprio (`/ajuda#id`) para mandar no WhatsApp.
- Conteúdo em `apps/web/src/help/` (dados, não texto solto em componente); teste garante ids únicos e que a busca
  acha por trecho sem acento.
- `/privacidade` (termo de uso + aviso de privacidade, beta) também abre sem login e é linkada da ajuda.

## Fora
Edição do conteúdo pelo site (muda pelo código), vídeos, chat de suporte.

## Implementação (08/12/2026)
`apps/web/src/help/content.ts` (9 tópicos, conferidos contra o código), `help/search.ts` (+ teste),
`pages/HelpPage.tsx`, `pages/PublicLayout.tsx`; `App.tsx` abre `/ajuda` e `/privacidade` antes do login;
links na tela de entrada e em Mais. **Ao mudar uma regra do site, atualizar a resposta correspondente.**
