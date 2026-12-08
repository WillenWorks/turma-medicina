# Spec 0009 — Materiais por disciplina: categorias, edição e upload de arquivos pequenos

> Status: implementado em 08/12/2026 · Épico 0001 · Depende de: 0003

## Contexto
Links do Drive por disciplina já existem (0003). Livros de Medicina têm ~20 MB: continuam **no Drive, por link**
(não ocupam o site). O site passa a aceitar **arquivos pequenos** (documentos, listas de exercícios, roteiros),
guardados no **Supabase Storage** — fora do repositório e do servidor da API.

## 1. Categorias
- `materials.category`: `pastas` (Pastas do Drive) · `livros` · `slides` · `listas` (Listas de exercícios) ·
  `resumos` · `roteiros` (Roteiros de aula prática) · `outros`. Padrão `outros`; links de pasta do Drive já existentes
  passam para `pastas` na migração.
- Página da disciplina agrupa por categoria (só as que têm itens), **Pastas do Drive primeiro** (é onde ficam os livros).

## 2. Editar e apagar
- Liderança (admin, líder, vice) edita título, categoria e link de um material (`POST /materials/update?id=`).
  Arquivo enviado não troca de conteúdo: para trocar, apaga e envia de novo.

## 3. Upload de arquivos pequenos
- Limite **10 MB** por arquivo. Tipos: PDF, Word, PowerPoint, Excel, texto, JPG/PNG.
  Acima de 10 MB: "Arquivo grande — suba no Drive da turma e cole o link aqui" (com o campo de link já aberto).
- Teto de espaço: **800 MB** no total (o plano grátis do Supabase tem 1 GB). Perto do teto, o painel do admin avisa;
  no teto, novos envios são recusados com mensagem clara.
- Fluxo (o arquivo **não passa** pela Vercel nem pelo Render):
  1. `POST /materials/upload-url` (liderança) com nome, tamanho e tipo → API valida e devolve URL de envio assinada.
  2. O navegador envia o arquivo direto ao bucket privado `materiais` (com barra de progresso).
  3. `POST /materials/create` com `storage_path` → material `kind = 'file'`.
- Abrir: `GET /materials/open?id=` (qualquer aluno logado) → redireciona para um link assinado válido por 5 min.
  O bucket é privado: só quem está logado no site baixa.
- Apagar: soft delete no banco; o arquivo é removido do bucket (libera espaço).
- Desenvolvimento local: os arquivos vão para `data/uploads/` (fora do git) por rotas que só existem em `development`.

## 4. Banco (migração 0012)
`materials`: + `category TEXT NOT NULL DEFAULT 'outros'`, `storage_path TEXT`, `file_name TEXT`, `size_bytes BIGINT`,
`mime_type TEXT`. Índice parcial por `(discipline_id, category) WHERE deleted_at IS NULL`.

## 5. Segredos (Render)
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (o usuário copia do painel do Supabase). Sem eles, o upload fica
desligado e a tela mostra só "colar link".

## Frontend Changes
- `components/Materials.tsx`: diálogo com abas **Link** / **Arquivo**, campo Categoria, barra de progresso,
  editar/apagar por item; lista agrupada por categoria; ícone por tipo de arquivo e tamanho ("PDF · 1,2 MB").
- `pages/DisciplineDetailPage.tsx`: seções por categoria.
- `pages/AdminPage.tsx`: espaço usado ("312 MB de 800 MB").

## Testes
- Regras puras: tipo/tamanho aceitos e recusados; nome de arquivo seguro no caminho do bucket; teto de espaço.
