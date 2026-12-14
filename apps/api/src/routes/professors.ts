import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { saveProfessorRequest, setProfessorDisciplinesRequest } from '@turma/shared/schemas'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive, requirePublisher } from '../plugins/auth'

const idQuery = z.object({ id: z.uuid('id is required') })

/** Professores, contatos e vínculos com disciplinas (spec 0021). */
export function professorRoutes(app: FastifyInstance, c: Container) {
  app.get('/professors', async (request) => {
    requireActive(request)
    return c.professorManager.list()
  })

  app.post('/professors/create', async (request) => {
    const user = requirePublisher(request)
    return c.professorManager.create(user, parse(saveProfessorRequest, request.body))
  })

  app.post('/professors/update', async (request) => {
    const user = requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.professorManager.update(user, id, parse(saveProfessorRequest, request.body))
  })

  app.post('/professors/disciplines/set', async (request) => {
    const user = requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.professorManager.setDisciplines(user, id, parse(setProfessorDisciplinesRequest, request.body))
  })

  app.post('/professors/delete', async (request) => {
    const user = requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.professorManager.delete(user, id)
  })
}
