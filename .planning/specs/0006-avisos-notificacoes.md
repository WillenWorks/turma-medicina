# Spec 0006 — Avisos e notificações (site, e-mail, WhatsApp) + API sempre acordada

> Status: aprovado em 07/12/2026 · Depende de: 0001–0005

## 1. Central de avisos (no site)
- Sino no topo/barra lateral com contador de não lidos → página **Avisos** com a lista (mais recentes primeiro).
- Aviso novo aparece como **toast** (canto da tela, some em 6 s, clicável) para quem estiver com o site aberto.
- Marcar um ou todos como lidos.

## 2. O que gera aviso (para o público do item + toda a liderança, nunca para quem fez a ação)

> Liderança (admin, líder, vice) recebe os avisos de **todas** as turmas/subturmas — decisão de 07/12/2026.
> Exceções pessoais: "te colocou no grupo" e "prazo amanhã" de tarefa vão só para o público do item.

| Gatilho | Aviso | E-mail? |
|---|---|---|
| Líder/vice/admin envia **aviso geral** | título + texto | se marcado "enviar por e-mail" |
| Nova **prova/trabalho/evento** da turma | "Nova prova: P1 de Anatomia — qui 10/12" | sim (prova/trabalho) |
| Nova **tarefa** | "Nova tarefa: … — prazo …" | não |
| **Aula cancelada** ou horário/sala alterados (só esta data) | "Aula cancelada: Embriologia — seg 07/12" | sim (cancelamento) |
| Alguém te coloca num **grupo** | "Marcos te colocou no Grupo 3 — Bases (09/12)" | não |
| **Lembrete** de prova/trabalho | 3 dias antes e 1 dia antes | sim |
| **Lembrete** de tarefa não concluída | 1 dia antes do prazo | não |

- Cada pessoa pode desligar os e-mails em **Mais → Perfil**. Avisos no site não desligam.
- Lembretes nunca duplicam (chave única por pessoa + item + tipo).

## 3. E-mail
- Fila no banco (outbox): o aviso nasce com e-mail "pendente"; um processo a cada minuto envia até 40 por vez pelo Brevo.
  Falha → tenta de novo até 3 vezes; aviso no site nunca depende do e-mail.

## 4. WhatsApp
- Botão **"Postar no WhatsApp"** em avisos, provas/eventos e tarefas: abre o WhatsApp com a mensagem pronta
  (título, data, link do site) — quem publica escolhe o grupo da turma.
- Envio automático pela API oficial (Meta Cloud API) fica fora: exige conta empresarial verificada e cobra por mensagem.
  Bibliotecas não oficiais violam os termos e o número é banido.

## 5. API sempre acordada
- `/health` consulta o banco (`select 1`). Um monitor gratuito (UptimeRobot) chama a cada 10 min:
  a API do Render não dorme e o Supabase não pausa. O processo de lembretes/e-mails depende disso.
