# Tutorial — manter a API acordada com o UptimeRobot (grátis)

**Por quê:** a API no Render (plano grátis) dorme após 15 min sem acesso, e o primeiro acesso depois leva ~50 s.
Dormindo, os processos internos param: fila de e-mails (a cada 1 min), lembretes de prova/tarefa (a cada 15 min),
e — quando entrarem — push e resumo diário. O Supabase grátis também pausa após 7 dias sem uso.
O endereço `/health` consulta o banco (`select 1`), então um único monitor mantém **as duas coisas** acordadas.

## Passo a passo (≈ 5 minutos)

1. Acesse **https://uptimerobot.com** → **Register for FREE**. Crie a conta (e-mail + senha) e confirme o e-mail.
   O plano grátis dá 50 monitores com checagem a cada 5 min — basta 1.
2. No painel, clique em **+ New monitor** (ou "Add New Monitor").
3. Preencha:
   | Campo | Valor |
   |---|---|
   | Monitor type | **HTTP(s)** |
   | Friendly name | `API turma-medicina` |
   | URL (or IP) | `https://turma-medicina-api.onrender.com/health` |
   | Monitoring interval | **5 minutes** (o menor do plano grátis) |
4. Em **How will we notify you? / Alert contacts**, marque o seu e-mail (vem cadastrado). Assim você fica sabendo
   se a API cair.
5. (Opcional) Em **Advanced settings**: Timeout **30 s** e "Request method" **GET**. Se a opção existir no seu plano,
   use o tipo **Keyword** com a palavra `"ok":true` para garantir que a resposta é a da API e que o banco respondeu.
6. Clique em **Create monitor**. Em 1–2 minutos o status fica **Up** (verde).

## Como conferir que funcionou
- No UptimeRobot: o monitor aparece **Up** e o gráfico de "Response time" fica estável (~100–300 ms depois do 1º acesso).
- No site: abrir https://turma-medicina.vercel.app depois de 30 min parado deve carregar na hora (sem os ~50 s).
- No Render (painel do serviço → Events/Logs): não aparecem mais ciclos de "Service spun down" / "starting".

## Observações
- **Horas do Render grátis:** são 750 h/mês por workspace. Uma API acordada 24 h gasta ~744 h num mês de 31 dias —
  cabe, mas **não crie outro serviço grátis no mesmo workspace** que também fique acordado, senão as horas acabam
  e os serviços param até o mês virar.
- Não use 1 minuto de intervalo em outro serviço de monitor: 5 min já basta (o Render dorme só após 15 min).
- O plano grátis do UptimeRobot é para uso não comercial — é o caso do site da turma.
- Se trocar o endereço da API, atualize a URL do monitor.
