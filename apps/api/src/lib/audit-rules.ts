/**
 * Registro das ações de administração (spec 0029). Só as rotas listadas aqui entram no registro, e só com
 * ação, alvo (id da query) e resultado: nada do corpo da requisição.
 */
export const AUDITED_ACTIONS: Record<string, string> = {
  'POST /admin/access-requests/review': 'Analisou pedido de acesso',
  'POST /admin/users/role': 'Mudou o papel de uma conta',
  'POST /admin/users/unlink': 'Desfez o vínculo de uma conta com a matrícula',
  'POST /admin/users/revoke-sessions': 'Desconectou os aparelhos de uma conta',
  'POST /admin/students/role': 'Mudou o papel de um aluno da lista',
  'POST /admin/wall-reports/resolve': 'Resolveu uma denúncia do mural',
  'POST /admin/storage/test': 'Testou o armazenamento de arquivos',
  'POST /students/import/apply': 'Importou a lista de alunos',
  'POST /disciplines/create': 'Criou uma disciplina',
  'POST /disciplines/update': 'Editou uma disciplina',
  'POST /disciplines/delete': 'Excluiu uma disciplina',
  'POST /invites/create': 'Criou um convite por link',
  'POST /invites/revoke': 'Cancelou um convite por link',
  'POST /cohort/branding': 'Mudou a marca da turma',
  'POST /terms/advance': 'Passou a turma para o próximo período',
  'POST /account/delete': 'Excluiu a própria conta',
}

/** Chave da ação para método + caminho (sem query string); null = não registrar. */
export function auditAction(method: string, url: string): string | null {
  const key = `${method.toUpperCase()} ${url.split('?')[0]!.replace(/\/+$/, '')}`
  return key in AUDITED_ACTIONS ? key : null
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function auditTarget(query: unknown): string | null {
  const id = (query as { id?: unknown } | null)?.id
  return typeof id === 'string' && UUID_RE.test(id) ? id : null
}
