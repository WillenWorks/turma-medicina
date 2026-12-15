# Registro do projeto — Site da Turma Medicina Unifacvest 2026–2032

> Documento de retomada: escopo, arquitetura, decisões (com o porquê), operação, armadilhas e pendências.
> Última atualização: 13/12/2026 · spec 0020 (VPS) · 120 testes de API + 7 de web passando.
>
> **Para retomar:** leia este arquivo, depois `CLAUDE.md` (regras de trabalho) e as specs em `.planning/specs/`.

---

## 1. Contexto e escopo

**Quem:** Willen Leolatto Carneiro (aluno do 1º período, subturma A1) é o admin/TI da turma de Medicina da Unifacvest
(Lages/SC), ingresso 2026/2, formatura prevista 2032. Líder: Larissa Sartor Dallabrida (A2). Vice-líder: Maria Eduarda
Farias Garcia (A1).

**Problema:** o Unimestre (sistema oficial) cobre matrícula, notas e frequência, mas não o dia a dia: o que foi dado
em cada aula, pendências, materiais, provas, qual subturma tem aula com quem. Tudo vivia espalhado em PDFs, planilhas,
Drive e WhatsApp — e o horário muda.

**Objetivo:** site responsivo (celular primeiro), privado para a turma, usado nos 12 períodos do curso.

**Estrutura da turma (2026/2, 1º período):** 51 alunos. Turma A (25) → A1 (13), A2 (12); Turma B (26) → B1 (13), B2 (13).
As subturmas são as mesmas em Habilidades Clínicas (MED05) e Integração de Saberes/PBL (MED09).

**Papéis:**

| Papel | Pode |
|---|---|
| `admin` | Tudo: papéis, pedidos de acesso, alunos, grade, moderação |
| `lider` / `vice_lider` | Mesmos poderes de publicação: agenda da turma, provas, tarefas, diário, materiais, avisos, grade, moderar comentários. Veem e recebem avisos de **toda a turma** |
| `aluno` | Ver o que é da sua turma/subturma, comentar, marcar tarefas, montar grupos, compromissos pessoais |
| Professores | Sem acesso (decisão do início do projeto) |

**Fora do escopo:** notas/frequência (Unimestre), acesso de professores, chat em tempo real, app nativo.

---

## 2. Funcionalidades entregues (por spec)

| Spec | Conteúdo |
|---|---|
| `0001` MVP | Login institucional + vínculo com o relatório de alunos; agenda semanal por turma/subturma; disciplinas; turma; compromissos pessoais |
| `0002` | **Grade editável** "desta data em diante" + **exceções por aula** (cancelar, horário, sala, juntar A e B); **grupos de trabalho por aula** com exclusividade e tempo real |
| `0003` | **Tarefas** (check por aluno + progresso anônimo), **diário de aula**, página da disciplina, **materiais por link** (Drive reconhecido), **painel do admin** |
| `0004` | **Comentários** (aula, tarefa, evento; moderação) e **exportação da agenda** `.ics` (arquivo + link de assinatura) |
| `0005` | **Login por código no e-mail** + deploy de teste (Supabase/Render/Vercel) |
| `0006` | **Central de avisos** (sino, página, toasts), **e-mail** (fila), **lembretes**, botão **WhatsApp**; `/health` toca o banco |
| (07/12) | Etiquetas de papel com ícones próprios; papel pela matrícula; liderança vê e recebe avisos de toda a turma |
| `0008` | **Configurações** (Mais → Configurações), **modo claro/escuro/automático**, **tamanho do texto**; preferências em `users.preferences` (JSONB, só o que mudou) |
| `0009` | **Materiais**: categorias (pastas do Drive primeiro), editar, **upload de arquivos ≤ 10 MB** direto ao Supabase Storage (bucket privado `materiais`, abre por link assinado de 5 min); livros continuam como link do Drive; Admin → Arquivos mostra o espaço (teto 800 MB) e testa o Storage |
| `0010` | **Agenda** em Lista / Dia / Semana / Mês (`?visao=&data=&disciplina=`), padrão nas Configurações; **filtro por disciplina** (chips); **busca** (`/buscar`, lupa no topo) em provas, tarefas, materiais e disciplinas, sem acentos |
| `0011` | **Desfazer** ao apagar prova/evento, tarefa ou material (aviso com botão por 8 s; API aceita até 10 min), **histórico de alterações** (`change_log`, `GET /history`) e **duplicar** prova/evento e tarefa |
| `0012` | **App instalável** (manifesto, ícones, cartão "Instalar" em Hoje/Mais, passo a passo do iPhone), **service worker** (`/sw.js`, aviso "Nova versão — Atualizar"), **uso sem internet** (cópia dos dados no aparelho por 7 dias, faixa "Sem conexão") e **contador de não lidos no ícone** |
| `0013` | **Notificações no celular (push)** com teste e lista de aparelhos; **canais por tipo de aviso** (e-mail na hora / no resumo / não; celular sim/não); **silêncio noturno**; **lembretes à escolha** (3 dias, 1 dia, manhã do dia); **resumo diário às 20:00** |
| `0014` | **Backup diário cifrado** do banco (GitHub Actions, usuário só-leitura `turma_backup`, artefatos 30/90 dias) e restauração local testada — `docs/backup.md` |
| `0015` | **Testes contra Postgres** (`npm run test:int`: migrações do zero, RLS, espelho do schema, avisos, tarefas, push, busca) e **CI** no GitHub a cada push |
| `0017` | **Entrar com senha**: código só no primeiro acesso e em "Esqueci a senha"; senha obrigatória (scrypt), bloqueio após 5 erros, sessão renovada com o uso; Configurações → Segurança |
| `0016` | **Revisão espaçada**: cartão "Revisar hoje" em Hoje (aulas de 1 dia, 1 semana e 1 mês atrás, com o diário), marcar revisado; Configurações → Estudo |
| `0018` | **Mural dos grupos** (`/grupos`): um mural por turma, subturma, **divisão** (nova, montada pela liderança em Turma → Divisões, ex.: inglês por nível) e **grupo de estudo** (qualquer aluno cria; sem liderança interna; fim por data, à mão ou após 60 dias sem postagens). Postagens + respostas, fixar (3), silenciar, **denúncia oculta na hora** e fila da liderança (Admin → Denúncias, só itens denunciados); termo de uso + aviso de privacidade (`/privacidade`, beta) aceitos antes do uso; **exclusão definitiva** (apagados 30 dias; murais encerrados 6 meses); atalho "Abrir mural deste grupo" na aula |
| `0019` | **Central de ajuda** (`/ajuda`, abre sem login): o site do ponto de vista do aluno em tópicos, busca sem acento, link por pergunta |
| `0020` | **Hospedagem própria na VPS** (infra pronta, virada pendente): imagem Docker no GHCR, Compose por ambiente com Postgres 18, nginx do host, CI com audit/gitleaks/Trivy, deploy com volta automática, backup restic → Google Drive com teste de restauração, migração do Supabase — `docs/vps.md` |
| `0021` | **Contatos dos professores** (`/professores`): e-mails (vários) e WhatsApp, tratamento, vínculo com várias disciplinas (inteira ou por turma), editados pela liderança/admin; botões WhatsApp/e-mail com mensagem pronta citando a disciplina do clique, também na disciplina e na aula; professores na busca |
| `0031` | **Anexos no mural** (pedido do Willen, 15/12/2026): até 5 arquivos/imagens (10 MB cada) por postagem ou resposta, só para os membros do mural, por link assinado de 2 h; denúncia esconde os anexos; apagados com a postagem/grupo; pendentes somem em 1 dia; 2 GB de espaço. Mesma migração `0028` no t1 e na plataforma |
| `0007` | **Editar provas/eventos** (antes só apagar); caixas **"Avisar a turma"** e **"Enviar por e-mail"** ao criar/editar eventos e tarefas; aviso de alteração com "nova data (antes: …)"; lembretes voltam a sair quando a data muda |

Telas (`apps/web/src/pages`): Login, Confirmar matrícula, Hoje, Agenda, Aula, Tarefas, Disciplinas, Disciplina,
Turma, Professores, Avisos, Grade semanal (liderança), Admin, Mais/Perfil, Grupos, Mural, Divisões e Denúncias (liderança),
Ajuda e Privacidade (públicas).

---

## 3. Arquitetura

```
navegador ── https://turma-medicina.vercel.app (React SPA no Vercel)
                 │  /api/*  ← repassado pelo Vercel (rewrite) → mesmo domínio = cookie de sessão first-party
                 ▼
            https://turma-medicina-api.onrender.com (Fastify no Render, plano free, Virgínia)
                 │  pooler de sessão IPv4 (aws-2-us-east-1.pooler.supabase.com:5432), SSL
                 ▼
            Supabase Postgres (projeto twlachoufvaxoxrwvbww, us-east-1, free)
            Brevo (API HTTPS) → e-mails de código e avisos
```

**Monorepo (npm workspaces):**

| Pasta | O quê |
|---|---|
| `apps/web` | React 19 + Vite 8 + TypeScript + Tailwind v4 + TanStack Query + React Router |
| `apps/api` | Node 24 + Fastify 5 + Drizzle ORM + zod; `migrations/*.sql` (fonte da verdade do schema) |
| `packages/shared` | Tipos, enums, regras de papel, datas/fuso, conversão snake↔camel; `./schemas` (zod) separado para não inflar o bundle do site |
| `data/private/` | **Fora do git (LGPD):** `alunos.csv` e `alunos.sql` gerado |
| `.planning/` | Specs e plano (fluxo Spartan: spec → plano → build) |

**Camadas da API** (padrão Spartan adaptado a TS): `routes/` (HTTP, validação, auth) → `managers/` (regras, permissões)
→ `repositories/` (SQL via Drizzle) / `services/` (externos: Google, e-mail). Rota nunca acessa banco direto.

**Convenções:**
- Banco: `snake_case`, `TEXT`, `TIMESTAMPTZ` (UTC), `uuid_generate_v4()`, soft delete (`deleted_at`), **sem FK** (integridade na aplicação), índices parciais `WHERE deleted_at IS NULL`, RLS ligado em todas as tabelas.
- API: JSON em `snake_case` (conversão na borda; código TS em camelCase). Estilo RPC: `GET` leitura, `POST` mutação (`/x/create`, `/x/update?id=`, `/x/delete?id=`), IDs em query string, listas `POST /x/list` com `offset/limit`.
- Datas: UTC em banco/API; exibição em `America/Sao_Paulo`.
- Erros: `AppError` com código e mensagem pronta em português; 5xx vão para o log com a causa.
- TDD nas regras de negócio (funções puras em `apps/api/src/lib/*` com testes em `apps/api/test/`).

---

## 4. Decisões e porquês (registro cronológico)

| # | Decisão | Por quê / alternativa descartada |
|---|---|---|
| 1 | **Node + TypeScript** no backend | Escolha do usuário (opção recomendada). Uma linguagem só, tipos compartilhados com o front. Kotlin/Micronaut (padrão do CLAUDE.md global) seria pesado para uma turma; Python/FastAPI também foi oferecido |
| 2 | **SPA (Vite) + API separada**, não Next.js | Pedido de front e back desacoplados; site estático hospeda de graça |
| 3 | Lista de alunos **não é cadastrada antecipadamente**: importa-se o relatório e o acesso é liberado no 1º login por vínculo | Pedido do usuário. Vínculo: nome identifica 1 aluno → automático; senão matrícula (código do Unimestre); senão pedido ao admin |
| 4 | Relatório e CSV em `data/private/` fora do git | LGPD: nomes + matrículas de terceiros |
| 5 | Horário vigente = **unificado dos docentes de 23/11** | Decisão do usuário. Divergências com o PDF da Turma B (Embriologia seg; Habilidades qua 18h15 B1×B2) — seguiu-se o unificado |
| 6 | Grade com `valid_from/valid_until` + **exceções por ocorrência** (`class_sessions`) | Horários mudam; "desta data em diante" preserva histórico; "só esta aula" não mexe na grade. Seed carrega a grade **só uma vez** (reexecutar não apaga edições feitas pelo site) |
| 7 | **Grupos de trabalho por aula**, qualquer aluno cria incluindo a si; exclusividade por **índice único** `(session_id, student_id)`; tempo real por **SSE** | Pedido do usuário (grupos mudam a cada aula; quem está em grupo não pode ser escolhido). Índice garante mesmo com cliques simultâneos. Máx. 8 por grupo (ajustável por aula) para ninguém "travar" a turma |
| 8 | **Google Cloud abandonado** | O usuário entrou no fluxo de "free trial" que exige cartão e aporte de R$170. (Observação: OAuth/Drive não exigem o trial — fica registrado caso se queira retomar) |
| 9 | **Login por código de 6 dígitos no e-mail institucional**; nome derivado do e-mail (`willen.leolatto.aluno` → "Willen Leolatto") | Substitui o Google. Posse da caixa institucional = prova de identidade. Código só como hash, 10 min, 5 tentativas, 5 códigos/15 min |
| 10 | Login Google **continua no código** (liga se houver `GOOGLE_CLIENT_ID`) | Opção futura sem retrabalho |
| 11 | **Materiais por link** (Drive reconhecido); upload direto ao Drive adiado | Upload exige credencial do Google Cloud (ver #8) |
| 12 | Deploy gratuito: **Supabase + Render + Vercel**, GitHub privado | Escolha do usuário para testar antes de servidor real |
| 13 | API e banco na **mesma região (EUA-Leste)** | Render free não tem servidor no Brasil; várias consultas por tela ficam rápidas perto do banco |
| 14 | Usuário de banco próprio **`turma_api`** (senha gerada localmente, enviada ao Supabase só como hash SCRAM) | Não depender da senha mestre; a senha nunca passou pelo chat |
| 15 | Repositório principal em **`WillenWorks/turma-medicina`** | Render e Vercel só tinham acesso à organização WillenWorks. Existe uma cópia antiga parada em `Willen-Leolatto/turma-medicina` (pode ser apagada) |
| 16 | Vercel repassa `/api/*` ao Render | Cookie de sessão no mesmo domínio do site (sem problemas de cookie de terceiros) |
| 17 | E-mail pela **API HTTPS do Brevo** (não SMTP) | Render free bloqueou a porta 587 (timeout de 120 s). Remetente: `willen.leolatto.aluno@unifacvest.edu.br` (verificado no Brevo) |
| 18 | **WhatsApp manual** (botão `wa.me` com texto pronto), sem envio automático | API oficial (Meta Cloud) exige empresa verificada e cobra por mensagem; bibliotecas não oficiais violam os termos e o número é banido |
| 19 | Avisos com **fila de e-mail** (outbox) a cada minuto e lembretes a cada 15 min, dentro da API | Simples para 1 instância; e-mail nunca bloqueia a ação. Lembretes deduplicados por chave única |
| 20 | **Papel pela matrícula** (`students.granted_role`) | Permite nomear líder/vice antes de a pessoa entrar. Papéis também podem vir do `.env` (`ADMIN_EMAILS`, `LIDER_EMAILS`, `VICE_LIDER_EMAILS`), reaplicados a cada login |
| 21 | **Liderança vê e recebe avisos de toda a turma** | Pedido do usuário. Exceções pessoais: "te colocou no grupo" e "prazo amanhã" de tarefa ficam só com o público |
| 22 | Etiquetas de papel com **ícones próprios** (escudo + bastão de Asclépio; coroa de louros; meio louro) | Pedido do usuário; identidade visual do brasão |
| 23 | Identidade visual do **brasão**: esmeralda `#0B3B30`/`#0F5A48`, dourado `#C9A227`, marfim `#FBF8EF`; **fonte do próprio aparelho** em tudo (`system-ui`: Roboto, San Francisco, Segoe) | Pedido do usuário. Em 08/12 a serifada Cormorant Garamond dos títulos saiu (parecia "feita por IA"); sem fonte para baixar, o site também abre mais rápido |
| 24 | **Quem publica escolhe se avisa** (caixas no formulário). Padrão: criar avisa; editar só avisa se a data/prazo mudou; e-mail padrão só para prova/trabalho | A líder errou a data de uma prova e, sem edição, apagou e recriou: a turma recebeu dois "Nova prova" sem saber que a data mudou. Correções de texto não devem gerar spam |
| 26 | Modo escuro por **tokens semânticos** (`page`, `surface`, `brand`, `brand-strong`) redefinidos em `html.dark`, não por `dark:` em cada componente | ~300 classes de cor; trocar variáveis mantém um só conjunto de classes. Script no `index.html` aplica o tema salvo antes do React (sem piscar) |
| 27 | Arquivos **só pequenos** (≤ 10 MB) no Supabase Storage; livros e grandes por **link do Drive** | Plano grátis tem 1 GB; o navegador envia direto ao Storage por link assinado (nada passa por Vercel/Render, que têm limite de corpo e banda). Bucket privado: só abre quem está logado, por link de 5 min. Sem chaves no Render, o upload fica desligado e só links funcionam |
| 28 | Extensões/funções no Supabase são criadas **pelo admin (conector)** antes do deploy; a migração fica condicional | A API conecta como `turma_api` (dono das tabelas, sem superusuário): `CREATE EXTENSION` ou trocar dono de função falhariam no deploy |
| 29 | Desfazer por **soft delete + prazo de 10 min**; arquivo do Storage só sai depois do prazo (limpeza periódica) | Restaurar é só zerar `deleted_at`; apagar o arquivo na hora impediria o desfazer de material |
| 31 | Push pelo padrão **Web Push com VAPID** (pacote `web-push`), sem Firebase; preferências de aviso dentro de `users.preferences.notifications` | Funciona em Android, computador e iPhone com o app instalado, sem conta em serviço extra; as chaves ficam só no Render |
| 32 | **Senha obrigatória** depois do primeiro acesso; o código do e-mail só cria/recria senha (sessão restrita de 30 min), não entra no site | Pedido do usuário: código toda vez era chato e o e-mail cai no spam. E-mail sozinho não basta (endereços previsíveis). Hash **scrypt** nativo do Node (sem pacote binário), regras NIST no `@turma/shared`, bloqueio por e-mail (não revela quem tem conta) |
| 30 | Service worker e cópia offline **escritos à mão**; o service worker **nunca** guarda `/api` | Controle total do que fica no aparelho (LGPD) e nada de dependência nova; a cópia de dados é a do próprio usuário, apagada ao sair |
| 33 | Mural é **mural, não chat**; liderança **não lê** murais de que não é membro (só itens denunciados) e denúncia **oculta na hora** | Pedido do usuário; privacidade dos grupos sem deixar conteúdo grave no ar esperando revisão |
| 34 | **Exclusão definitiva** (DELETE) de postagens apagadas em 30 dias e murais encerrados em 6 meses — exceção à regra de soft delete | LGPD: "apagar é apagar"; rotina a cada 6 h no `WallManager` |
| 35 | Aviso do mural **sem o texto** da postagem; mural fora da cópia offline e do service worker | Nada apagado sobra em avisos, e-mail, push ou no aparelho |
| 36 | **Responsável pelos dados: Willen Leolatto** (admin do site); conteúdo publicado é responsabilidade de quem escreveu; termo em **versão beta** (`TERMS_VERSION`, nova versão = novo aceite) | Decisão do usuário em 08/12/2026 |
| 37 | Divisão = `class_groups.kind = 'divisao'` (abaixo do período) e o **importador de alunos só refaz turma/subturma** | Vira público de aulas e avisos sem código novo; reimportar não apaga as divisões |
| 38 | **Sair de Vercel + Render + Supabase para a VPS Hostinger** (Campinas/BR), padrão comum a todos os apps da VPS (proposta aprovada em 13/12/2026, sem nada que gere custo) | Render dorme, Supabase pausa e ambos ficam nos EUA; dados no Brasil ajudam na LGPD; base para o MemoryMed multi-tenant. Domínios neutros: `t1.memorymed.cloud` (produção) e `dev.memorymed.cloud` (homologação com senha e só dados fictícios) |
| 39 | **Imagem montada no GitHub e publicada no GHCR**; a VPS só baixa e troca; deploy com usuário `deploy` (não root) | Build na VPS competia por memória com o portal gundam; tag = SHA permite voltar versão em segundos |
| 40 | **Postgres próprio por app**, sem porta, rede sem internet; `turma_owner` (migrações) separado de `turma_api` (só DML, `BYPASSRLS`) | Isolamento entre apps e menor estrago se a API for comprometida. `BYPASSRLS` mantém o comportamento de antes (a API era dona das tabelas, que ignora RLS) |
| 41 | **Arquivos de Materiais no disco da VPS** (`STORAGE_DRIVER=local`, links assinados pela API) | Sem Supabase Storage; o mesmo código do desenvolvimento, já testado; entram no backup diário |
| 42 | **Backup restic → Google Drive** (grátis) com teste de restauração mensal automático | Restrição de custo zero; restic cifra e desduplica; backup não testado não conta |
| 43 | **Virada para a VPS começando do zero** (13/12/2026): só a lista de alunos foi copiada; o resto é recadastrado | Cortar o vínculo com Supabase e Render de uma vez; o uso real ainda era pequeno |
| 44 | **Contatos de professores só institucionais** (14/12/2026): o cadastro guarda vários e-mails, mas a carga inicial e a orientação são só `@unifacvest.edu.br`; WhatsApp só se o professor divulgou à turma | Decisão do Willen; minimiza dado pessoal de terceiros (LGPD) |
| 45 | **Homologação com "modo demonstração"** (15/12/2026): `DEMO_LOGIN_ENABLED` libera entrar sem e-mail no `dev.memorymed.cloud`; a API recusa subir com isso em `t1` | O dev só tem dados fictícios e não envia e-mail; a mesma imagem serve os dois ambientes, então a tela pergunta ao servidor (`GET /auth/options`) |
| 46 | **Multi-tenant com `cohort_id` em toda tabela da turma** (spec 0022, 15/12/2026), turma 1 com UUID fixo, DEFAULT provisório | Migração só aditiva: o t1 vira a turma 1 sem mudar nenhuma linha e a API atual segue funcionando; o DEFAULT sai quando todas as escritas passarem a turma (fase 2b) |
| 47 | **Isolamento por turma no banco (RLS)** em vez de filtrar `cohort_id` em cada consulta (spec 0022, fase 2b): turma pelo subdomínio → `AsyncLocalStorage` → `app.cohort_id` por conexão → papel `turma_rls` sem BYPASSRLS | Uma consulta esquecida não vaza (sem contexto não vê nada); ~2.500 linhas de repositórios ficaram como estavam; a API anterior (BYPASSRLS) segue funcionando com o banco novo, então a volta automática do deploy é segura |
| 48 | **Anexos do mural no disco da VPS, separados da cota de Materiais (2 GB)** e com **novo aceite do termo** (15/12/2026) | O termo do mural dizia "sem fotos e arquivos"; imagens aumentam o risco de dado de paciente, então o aceite é refeito com a regra explícita. Numeração 48 e spec 0031 para não colidir com a branch `plataforma` |
| 25 | Mudança de data **aposenta** as chaves de lembrete do item (sufixo `:substituido:<ts>`) em vez de mudar o formato da chave | Os avisos antigos ficam na lista de cada aluno e nada é reenviado para itens que não mudaram |

---

## 5. Infraestrutura e acessos

| Peça | Onde | Identificador |
|---|---|---|
| Código | GitHub (**público**) | `WillenWorks/turma-medicina` (remote `origin`); cópia antiga `Willen-Leolatto/turma-medicina` (remote `pessoal`) |
| Banco | Supabase, org WillenWorks (free) | projeto `twlachoufvaxoxrwvbww`, us-east-1, pooler `aws-2-us-east-1.pooler.supabase.com:5432`, usuário `turma_api.twlachoufvaxoxrwvbww` |
| API | Render, "My Workspace" (free, Virgínia) | serviço `srv-dca3a6avcj2c73daq8b0` → https://turma-medicina-api.onrender.com |
| Site | Vercel, time "Willen's projects" **na conta do navegador do usuário** (o conector do Claude enxerga outra conta homônima) | https://turma-medicina.vercel.app — **Root Directory = `apps/web`** |
| E-mail | Brevo (free, 300/dia) | API key em `BREVO_API_KEY` no Render |

**Onde ficam os segredos (nunca no git):**
- `turma-medicina/.env.supabase` (só no computador do admin): senha do `turma_api`, `DATABASE_URL` e `SESSION_SECRET` de produção.
- Render → Environment: `DATABASE_URL`, `SESSION_SECRET`, `BREVO_API_KEY`, `SMTP_*` (antigos, podem ser removidos).
- `.env` local: desenvolvimento.

**Variáveis da API em produção (Render):** `NODE_ENV=production`, `HOST=0.0.0.0`, `DATABASE_URL`, `DATABASE_SSL=true`,
`SESSION_SECRET`, `ALLOWED_EMAIL_DOMAIN=unifacvest.edu.br`, `ADMIN_EMAILS`, `LIDER_EMAILS`, `VICE_LIDER_EMAILS`,
`DEV_LOGIN_ENABLED=false`, `WEB_ORIGIN=https://turma-medicina.vercel.app`, `PUBLIC_API_URL=https://turma-medicina.vercel.app/api`,
`BREVO_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=https://turma-medicina.vercel.app` (push; gerar com `npm run vapid -w @turma/api -- <arquivo>`), `MAIL_FROM="Medicina 2026-2032 <willen.leolatto.aluno@unifacvest.edu.br>"`.
No Vercel nenhuma variável é necessária (`VITE_API_URL` cai em `/api` em produção).

**Deploy:** `git push origin main` → Render e Vercel publicam sozinhos. O start do Render roda
`migrate.js && seed.js && server.js` (migrações e seed idempotentes).

---

## 6. Como operar

**Rodar localmente** (Node 22+, Docker):
```bash
npm install
cp .env.example .env                 # gerar SESSION_SECRET (comando no arquivo)
npm run db:up && npm run db:migrate && npm run db:seed && npm run import:alunos
npm run dev:api                      # http://localhost:3333 — código de login aparece no terminal
npm run dev:web                      # http://localhost:5173 — tem "modo desenvolvimento" (entrar sem e-mail)
npm test && npm run test:int && npm run typecheck && npm run build
```

**Nova migração:** criar `apps/api/migrations/00NN_descricao.sql` + espelhar em `apps/api/src/db/schema.ts`.
Em produção roda sozinha no próximo deploy. Se criar tabela nova, ligar RLS nela (como na 0009).

**Importar/atualizar alunos em produção:** a rede do admin bloqueia as portas do Postgres (5432/6543), então:
`npm run students:sql -w @turma/api` gera `data/private/alunos.sql` → executar no Supabase (SQL editor ou conector
do Claude, que roda como `postgres` — tem acesso às tabelas desde a migração 0008).

**Papéis:** pelo site (Admin → Alunos: papel por matrícula; Admin → Usuários). Lembrar que e-mails em
`*_EMAILS` no Render recebem o papel de novo a cada login.

**Horário novo:** pela tela Grade semanal ("vale a partir de"). Não reexecutar o seed para isso.

**Anúncio para a turma:** texto pronto em `docs/anuncio-whatsapp.md`.

---

## 7. Armadilhas conhecidas (aprendidas no caminho)

- **Senha (spec 0017):** sessão vale `SESSION_TTL_DAYS` desde o **último uso** (renova 1×/dia). O site confere a sessão ao abrir e volta para a tela de entrada na primeira resposta `UNAUTHENTICATED` — senão a cópia offline seguia mostrando dados de uma conta desconectada.
- **Rede do admin bloqueia 5432/6543**: impossível conectar no Supabase a partir do PC; usar o conector HTTPS/SQL editor.
- **Render free bloqueia SMTP** (25/465/587): por isso e-mail vai pela API HTTPS do Brevo.
- **Render free dorme após 15 min** (1º acesso ~50 s) e o **Supabase pausa após 7 dias** sem uso → precisa do monitor no `/health` (UptimeRobot ativo desde 08/12, `HEAD` a cada 5 min).
- **Vercel com Root Directory = `apps/web`**: por isso existem `vercel.json` na raiz **e** em `apps/web` (instala na raiz com `cd ../..`). Ao mudar o endereço da API, atualizar os dois.
- **Vercel com `NODE_ENV=production`** pulava devDependencies → `npm ci --include=dev`.
- **Pooler do Supabase:** o host certo é `aws-2-…` (não `aws-0`/`aws-1`); usuário no formato `usuario.projeto`.
- **SPF do domínio unifacvest não autoriza o Brevo** → códigos/avisos podem cair no spam (resolver só com a TI da faculdade incluindo o Brevo no DNS).
- **Windows Smart App Control** bloqueia binários nativos do rollup (usar esbuild/rolldown, como já está).
- **Ferramentas do Claude no Windows:** heredoc/`node -e` às vezes engolem `\\` e crases em código — conferir arquivos com regex ou template strings após editar por shell (preferir a ferramenta de edição).
- **SSE atrás do repasse do Vercel** pode ser cortado; o site recai em atualização a cada 30–60 s (funciona igual, só mais devagar).
- **Seed** não recria a grade se ela já existe (proteção para não apagar edições e grupos).
- **`.env` local tem `NODE_ENV=development`** e o Vite lê o `.env` da raiz: build local sai em modo dev (sem
  service worker). Para testar o PWA, buildar com `NODE_ENV=production VITE_API_URL=/api` (no Git Bash, com
  `MSYS_NO_PATHCONV=1`, senão `/api` vira `C:/Program Files/Git/api`).
- **Push não funciona em navegador automatizado** (Playwright): a assinatura é negada. Testar o envio contra um
  serviço falso em HTTPS e a exibição pelo DevTools (`ServiceWorker.deliverPushMessage`); o resto, num celular.
- **GitHub desliga workflows agendados** (backup) após 60 dias sem atividade no repositório: reativar em Actions.
- **Push no iPhone** só no app instalado (iOS 16.4+); o remetente VAPID precisa ser `https:` ou `mailto:`.
- **Service worker em cache:** se um bug de cache aparecer em produção, publicar de novo resolve (o `sw.js`
  muda a cada deploy e o site oferece "Atualizar"); o `sw.js` nunca guarda `/api`.

---

## 8. Pendências e próximos passos

**Do usuário (operação):**
1. **Push**: chaves no Render ✅; falta ativar e testar num celular de verdade (nenhum aparelho inscrito em 08/12).
2. Postar provas/tarefas reais antes de divulgar; divulgar com `docs/anuncio-whatsapp.md` (avisar sobre o spam).
   Pedir à liderança para preencher o **diário de aula** (ele aparece no "Revisar hoje").
3. Higiene: apagar `SMTP_USER`/`SMTP_PASS` no Render e a chave SMTP antiga no Brevo; apagar o repositório
   duplicado `Willen-Leolatto/turma-medicina` (só tem os 3 primeiros commits); guardar a senha dos backups num
   gerenciador e apagar `senha-dos-backups.txt` e `chaves-push-render.txt` da Área de Trabalho.
4. Pedir à TI da Unifacvest para incluir o Brevo no SPF/DKIM de `unifacvest.edu.br` (tirar e-mails do spam).
5. **Privacidade**: definir um e-mail de contato para o aviso de privacidade (hoje diz "fale com o administrador
   pessoalmente, pelo grupo ou pela liderança"); revisar o texto beta. Montar as **divisões** de inglês em Turma → Divisões.

**Concluído em 08/12/2026:** UptimeRobot (conferido nos logs: checagem a cada 5 min); épico de qualidade de vida (0008–0013), backup (0014), testes/CI (0015),
revisão espaçada (0016) — com isso as Fases 1–4 do plano estão entregues.

**Migração para a VPS (spec 0020, `docs/vps.md`):** infraestrutura pronta no repositório em 13/12/2026.
Falta o Willen criar os segredos/variáveis no GitHub e rodar *VPS — manutenção* (preparar → ambientes → backup);
depois ensaio da migração, **virada combinada** (redirecionar Vercel, manter Render só para o `.ics`), atualizar
o aviso de privacidade e a Central de ajuda (dados no Brasil) e, após 30 dias, apagar o Supabase. Login root da
VPS só fecha depois que o deploy do portal gundam deixar de usar root.

**MemoryMed (plano aprovado em 15/12/2026):** dev ativo em `dev.memorymed.cloud` (dados fictícios); multi-tenant
fases 2a e 2b prontas (spec 0022: `cohort_id` + RLS por turma, turma pelo subdomínio). Próximo: configuração por turma
(hoje no `.env`), cadastro self-service, LGPD/backup diário e cobrança.

**Técnicos (quando o uso pedir):**
- **"Excluir minha conta"** pelo próprio site (LGPD; adiado pelo usuário em 08/12 — por ora o admin atende o pedido).
- Mural: fotos/arquivos (fora da v1), edição do conteúdo da ajuda pelo site.
- Upload direto ao Drive (precisa de credencial Google Cloud — ver decisão #8).
- Se houver mais de uma instância da API: trocar o emissor em memória (`SessionEvents`) por Postgres LISTEN/NOTIFY.
- Próximos períodos: novo `terms`, grupos e disciplinas (seed/telas preparados para isso).
