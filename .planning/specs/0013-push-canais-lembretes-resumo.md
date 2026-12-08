# Spec 0013 — Push, canais por tipo de aviso, silêncio noturno, lembretes à escolha e resumo diário

> Status: aprovado em 08/12/2026 · Épico 0001 · Depende de: 0006, 0008, 0012

## 1. Canais por tipo de aviso (Configurações → Notificações)
| Tipo | Avisos (`kind`) | Site | E-mail (padrão) | Push (padrão) |
|---|---|---|---|---|
| Provas e eventos | `event_created`, `event_updated` | sempre | imediato | ligado |
| Tarefas | `task_created`, `task_updated` | sempre | desligado | ligado |
| Mudanças de aula | `session_changed` | sempre | imediato | ligado |
| Avisos gerais | `announcement` | sempre | imediato | ligado |
| Grupos | `group_added` | sempre | desligado | ligado |
| Lembretes | `reminder_event`, `reminder_task` | sempre | imediato | ligado |

- E-mail por tipo: **imediato**, **no resumo diário** ou **desligado**. Push: ligado/desligado.
- **Regra decidida pelo usuário:** e-mail só sai se quem publicou marcou "Enviar por e-mail" **e** o aluno não
  desligou aquele tipo. Push segue só a escolha do aluno, sempre que houver aviso no site.
- Migração: quem tinha `notify_email = false` fica com e-mail desligado em todos os tipos.

## 2. Push
- Web Push com chaves VAPID (biblioteca `web-push`). Tabela `push_subscriptions` (usuário, endpoint único, chaves,
  nome do aparelho, último envio ok, …) + RLS.
- Configurações: "Ativar notificações neste aparelho" (pede permissão no toque), lista de aparelhos com remover,
  "Enviar notificação de teste". iPhone: só com o app instalado (iOS 16.4+) — a tela explica.
- `notifications.push_status` (`pending|sent|skipped|held|failed`) + `push_after`. Enviado logo após o aviso nascer
  e pela fila a cada minuto. Resposta 404/410 do serviço de push → aparelho removido.
- Tocar na notificação abre o link do aviso (foca a aba aberta, se houver).

## 3. Silêncio noturno
- Padrão ligado, 22:00–07:00 (horário de Brasília), ajustável. Push nesse intervalo fica `held` até o fim.
  Não afeta e-mail nem o site.

## 4. Lembretes à escolha
- Provas/trabalhos: **3 dias antes**, **1 dia antes**, **manhã do dia (07:00)** — padrão 3 dias + 1 dia.
- Tarefas: **1 dia antes**, **manhã do dia do prazo** — padrão 1 dia.
- Cada lembrete vai só para quem escolheu aquela janela (deduplicação por pessoa continua).

## 5. Resumo diário
- Às **20:00**, para quem tem algum tipo em "no resumo diário" ou ligou "Resumo de amanhã":
  "Amanhã (qua 09/12): 3 aulas · Prova de Anatomia 08:00 · Tarefa X vence 23:59" + avisos do dia guardados para o resumo.
- Canal do resumo: e-mail e/ou push (escolha da pessoa). Um e-mail por pessoa por dia, no máximo
  (ajuda no limite de 300/dia do Brevo).

## 6. Segredos (Render)
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` — gerados no computador do admin por `npm run vapid -w @turma/api`.
`VAPID_SUBJECT` = endereço do site. Sem as chaves, push fica desligado e a tela explica.

## Testes
- Canal efetivo por tipo (publicador × preferência); silêncio noturno (dentro/fora, virada da meia-noite);
  janelas de lembrete por pessoa (incl. "manhã do dia" no fuso); montagem do resumo; categoria de cada `kind`.
