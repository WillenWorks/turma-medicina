# Spec 0005 — Login por código no e-mail e deploy de teste

> Status: aprovado em 04/12/2026 (Google Cloud inviável: o trial exige cartão + R$170)

## 1. Login por código
1. Aluno digita o e-mail `@unifacvest.edu.br` → recebe um código de 6 dígitos (vale 10 min).
2. Digita o código → entra. Ter acesso à caixa institucional é a prova de identidade (equivale ao `hd` do Google).
3. Nome vem do e-mail: `willen.leolatto.aluno@` → "Willen Leolatto" → vínculo automático com o relatório
   pelas mesmas regras de antes (primeiro nome + sobrenome únicos). Se não der, pede a matrícula; se não der, pedido ao admin.
4. Segurança: código guardado só como hash; máx. 5 tentativas por código; máx. 5 códigos por e-mail a cada 15 min;
   limite por IP; resposta não revela se o e-mail já tem conta.
5. Envio: conta Gmail com "senha de app" (SMTP, grátis, ~500/dia). Em desenvolvimento, o código aparece no terminal da API.
6. Login Google continua no código e liga sozinho se um dia houver `GOOGLE_CLIENT_ID`.

## 2. Deploy de teste (tudo no plano gratuito)
| Peça | Onde | Observação |
|---|---|---|
| Código | GitHub privado `turma-medicina` | sem `.env` e sem `data/private/` |
| Banco | Supabase (Postgres) | pausa após 7 dias sem uso |
| API | Render (web service free) | dorme após 15 min; 1º acesso leva ~50 s |
| Site | Vercel (hobby) | `/api/*` é repassado ao Render → cookie de sessão no mesmo domínio |

Lista de alunos é importada no Supabase a partir do computador do admin (nunca vai para o GitHub).
