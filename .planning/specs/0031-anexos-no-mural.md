# 0031 — Anexos no mural dos grupos

> Pedido do Willen (15/12/2026): nos grupos (ex.: grupo de PBL com 8 pessoas), trocar mensagens com arquivos e imagens,
> visíveis só ao grupo, até o grupo acabar. Vale para o t1 (dev → main) e para a plataforma.
> O mural (spec 0018) já tem grupos de estudo com data de fim, postagens e respostas; faltava anexo (a 0018 deixava de fora).

## Regras
- Postagem ou resposta pode ter **até 5 anexos**; com anexo, o texto é opcional.
- Tipos e tamanho iguais aos de Materiais: imagem JPG/PNG, PDF, Word, PowerPoint, Excel, texto; **até 10 MB** cada.
- Espaço total dos anexos do mural: **2 GB** (por turma na plataforma), separado da cota de Materiais.
- **Só membros** do mural enviam e veem. Link de leitura assinado e temporário (2 h), gerado na leitura do mural, que confere a participação.
- Grupo encerrado: não recebe anexos (só leitura). Postagem **denunciada** esconde os anexos junto com o texto (o autor ainda vê);
  a liderança vê os anexos do item na fila de denúncias.
- Exclusão: apagar a postagem apaga os anexos (de vez em 30 dias, linha e arquivo); grupo encerrado é apagado 6 meses após o fim
  com os anexos; anexo enviado e **não publicado** é apagado em 1 dia.
- Aviso fixo continua: nada de foto/documento de paciente. Novo termo (`TERMS_VERSION`) porque o termo antes dizia "sem fotos e arquivos".

## Fluxo
1. `POST /walls/attachments/upload-url` `{ space, file_name, size_bytes, mime_type }` → `{ id, url, headers, mime_type }`
   (cria o anexo pendente; confere membro, termo, grupo aberto, tipo, tamanho e espaço).
2. Navegador envia o arquivo direto (PUT) para o link assinado (disco da VPS, rota `/dev-storage`).
3. `POST /walls/posts/create` `{ space, body, parent_id?, attachment_ids[] }`: só aceita anexos da própria pessoa, do mesmo mural, não usados.
4. `GET /walls/detail` devolve `attachments[]` em cada postagem `{ id, name, mime_type, size_bytes, image, url }`.

## Banco
Migração `0028_wall_attachments.sql` (mesmo arquivo no t1 e na plataforma; a parte de `cohort_id` + `cohort_isolation`
só roda onde existe `cohorts`). RLS ligada. Arquivos em `mural/<uuid>-<nome-seguro>`.

## Tela
Caixa de postagem/resposta com "Anexar" (vários de uma vez, progresso, tirar antes de postar); imagens em miniatura
(abrem em nova aba) e arquivos como linhas com ícone, nome e tamanho. Fila de denúncias mostra os anexos.
Central de ajuda (Mural → "Posso mandar fotos e arquivos?") e aviso de privacidade atualizados.

## Testes
`test/wall-attachment-rules.test.ts` (regras) e `test/integration/wall-attachments.int.test.ts` (membro envia/vê, não membro não;
anexo alheio/usado/tipo/tamanho recusados; denúncia esconde; grupo encerrado; rotina apaga pendentes e arquivos).
