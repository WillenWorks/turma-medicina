# 0017 — Entrar com senha

> Status: **implementado em 08/12/2026** — aprovado no mesmo dia (senha obrigatória; código só no primeiro acesso e em "Esqueci a senha").

## Problema
Hoje o único jeito de entrar é o código de 6 números no e-mail institucional, e a sessão vale 30 dias fixos a partir
do login. Resultado: código novo todo mês (e a cada "Sair"), com o e-mail institucional caindo no spam.

## Decisões
1. **Primeiro acesso** (aba "Primeiro acesso"): código no e-mail institucional → **criar senha** → confirmar
   matrícula (fluxo atual). A senha vem antes da matrícula: quem parar no meio já volta com e-mail + senha.
2. **Entrar** (aba padrão): e-mail institucional + senha. Formulário com `autocomplete` correto para o gerenciador
   de senhas do celular salvar e preencher.
3. **Esqueci a senha**: código no e-mail → senha nova. O código **não é forma de login** para quem já tem senha:
   a sessão aberta pelo código só serve para criar a senha nova (vale 30 min). Trocar a senha desconecta os outros
   aparelhos e manda um e-mail avisando.
4. **Quem já tem conta sem senha** (os primeiros usuários): no próximo acesso (a sessão atual continua valendo),
   o site pede para criar a senha antes de qualquer coisa.
5. **Senha obrigatória no servidor**: novo status `needs_password` (antes de `needs_claim`). `requireActive`
   já bloqueia tudo que não é `active`.

## Segurança
- Hash **scrypt** (`node:crypto`, sem pacote nativo): N=2^14, r=8, p=5 (linha da OWASP), sal de 16 bytes por senha,
  formato `scrypt$N$r$p$sal$hash` (dá para subir o custo depois sem quebrar as senhas antigas). Comparação com
  `timingSafeEqual`.
- Regras (NIST 800-63B), iguais no site e na API (`@turma/shared`): 10 a 128 caracteres; sem exigência de símbolo;
  recusa senha comum/sequência ("1234567890", "qwertyuiop"), e senha que, tirando nome, e-mail e palavras óbvias
  ("medicina", "unifacvest", "senha"…), sobra menos de 6 letras/números ("Willen2026!", "medicina2026").
- **Tentativa e erro**: 5 senhas erradas para um e-mail em 15 min → esse e-mail espera 15 min (vale para e-mail
  existente ou não, para não revelar quem tem conta); mais o limite por IP da rota (10/min).
  Mensagem única: "E-mail ou senha incorretos." E-mail sem conta também roda o scrypt (mesmo tempo de resposta).
- Senha fica em tabela própria `user_passwords` (RLS, sem FK); falhas em `login_failures`.
- O log do servidor não registra corpo de requisição (Fastify padrão) — a senha nunca aparece nos logs.
- **Sessão renovada com o uso**: 60 dias desde o último uso (renova no máximo 1×/dia, banco e cookie).
  "Sair" encerra só aquele aparelho; Configurações → Segurança: trocar senha e "Desconectar outros aparelhos".

## API
| Rota | Corpo | Resposta |
|---|---|---|
| `POST /auth/password/login` | `email`, `password` | `{ status }` + cookie |
| `POST /auth/email/request` | (igual) primeiro acesso e esqueci a senha | `{ sent }` |
| `POST /auth/email/verify` | (igual) | `{ status }`; se a conta já tem senha, sessão restrita (30 min) com `needs_password` |
| `POST /auth/password/set` | `password`, `current_password?` | `{ status }` — atual exigida só em troca normal |
| `POST /auth/sessions/revoke-others` | — | `{ revoked }` |
| `GET /auth/me` | — | ganha `has_password` |

## Banco (migração 0018)
- `user_passwords(user_id, password_hash, changed_at)` — único parcial por `user_id`.
- `login_failures(email)` — uma linha por erro; índice `(email, created_at)`; sucesso apaga (soft delete).
- `sessions.requires_password BOOLEAN NOT NULL DEFAULT false`.

## Frontend
- `LoginPage`: abas **Entrar** | **Primeiro acesso**; link "Esqueci a senha" (fluxo do código com outro título);
  campo de senha com mostrar/ocultar.
- `SetPasswordPage` (portão quando `status === 'needs_password'`): "Crie sua senha" / "Crie uma senha nova",
  nova + confirmar, lista de requisitos ao vivo, campo `username` oculto para o gerenciador de senhas.
- Configurações → **Segurança**: trocar senha (atual, nova, confirmar) e "Desconectar outros aparelhos".

## Testes
- Regras: senha (tamanho, comum, sequência, nome/e-mail), formato/verificação do hash, renovação da sessão.
- Integração: criar senha → login certo/errado → bloqueio após 5 → esqueci (sessão restrita, troca derruba as
  outras sessões) → troca exige a atual.

## Fora
Passkeys (digital/Face ID) — depois, se a turma pedir. Login com Google segue desligado em produção.

## Notas de implementação (08/12/2026)
- Status `needs_password` calculado em `AuthManager.statusOf(user, sessãoRestrita)`; `POST /auth/claim` e
  "Desconectar outros aparelhos" recusam enquanto a senha não existe.
- Criar a primeira senha **não** desconecta os outros aparelhos (só troca/recriação), para não derrubar o celular
  de quem cria a senha no computador.
- Achado no teste do navegador: o aparelho desconectado seguia mostrando a cópia offline. Agora a sessão é
  conferida ao abrir o site e qualquer `UNAUTHENTICATED` volta para a tela de entrada (`main.tsx`).
- Render tinha `SESSION_TTL_DAYS=30` explícito; com a renovação pelo uso, 30 dias sem abrir o site já resolve —
  o valor da spec (60) foi ajustado no painel.
