import type { FastifyInstance } from 'fastify'
import { MAX_UPLOAD_BYTES } from '@turma/shared'
import { z } from 'zod'
import { AppError } from '../lib/errors'
import { STORAGE_PATH_PATTERN } from '../lib/storage-rules'
import { parse } from '../lib/validate'
import type { LocalDiskStorage } from '../services/file-storage'

const signedQuery = z.object({
  path: z.string().regex(STORAGE_PATH_PATTERN),
  expires: z.coerce.number(),
  signature: z.string().min(10),
})

/** Armazenamento local (desenvolvimento e VPS): envio e leitura por link assinado, como o Storage do Supabase. */
export function devStorageRoutes(storage: LocalDiskStorage) {
  return async (app: FastifyInstance) => {
    app.addContentTypeParser('*', { parseAs: 'buffer', bodyLimit: MAX_UPLOAD_BYTES + 1024 }, (_req, body, done) => done(null, body))

    app.put('/dev-storage', async (request) => {
      const q = parse(signedQuery, request.query)
      if (!storage.verify(q.path, q.expires, 'put', q.signature)) throw new AppError('FORBIDDEN', 'Link de envio inválido ou vencido.')
      await storage.write(q.path, request.body as Buffer)
      return { ok: true }
    })

    app.get('/dev-storage', async (request, reply) => {
      const q = parse(signedQuery, request.query)
      if (!storage.verify(q.path, q.expires, 'get', q.signature)) throw new AppError('FORBIDDEN', 'Link inválido ou vencido.')
      const data = await storage.read(q.path)
      return reply.type(q.path.endsWith('.pdf') ? 'application/pdf' : q.path.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/octet-stream').send(data)
    })
  }
}
