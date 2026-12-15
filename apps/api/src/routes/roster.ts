import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requirePublisher } from '../plugins/auth'

const idQuery = z.object({ id: z.uuid('id is required') })
const disciplineBody = z.object({
  code: z.string().max(20),
  name: z.string().max(200),
  shortName: z.string().max(40).nullish(),
  color: z.string().max(10).nullish(),
})
// ~400 linhas de planilha cabem com folga.
const importBody = z.object({ text: z.string().min(1, 'Cole a planilha').max(200_000, 'Planilha grande demais') })

/** Montar a turma pelo site (spec 0024): disciplinas e importação de alunos. Só a liderança. */
export function rosterRoutes(app: FastifyInstance, c: Container) {
  app.post('/disciplines/create', async (request) => {
    requirePublisher(request)
    return c.rosterManager.createDiscipline(parse(disciplineBody, request.body))
  })

  app.post('/disciplines/update', async (request) => {
    requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.rosterManager.updateDiscipline(id, parse(disciplineBody, request.body))
  })

  app.post('/disciplines/delete', async (request) => {
    requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.rosterManager.deleteDiscipline(id)
  })

  app.post('/students/import/preview', async (request) => {
    requirePublisher(request)
    return c.rosterManager.previewImport(parse(importBody, request.body).text)
  })

  app.post('/students/import/apply', async (request) => {
    requirePublisher(request)
    return c.rosterManager.applyImport(parse(importBody, request.body).text)
  })
}
