import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { agendaQuery, createEventRequest, SCOPE_CHOICES, updateEventRequest } from '@turma/shared/schemas'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive } from '../plugins/auth'

const idQuery = z.object({ id: z.uuid('id is required') })
const searchQuery = z.object({ q: z.string().max(200).default('') })
const agendaWithGroup = agendaQuery.extend({ groupId: z.uuid().optional(), scope: z.enum(SCOPE_CHOICES).default('mine') })

export function academicRoutes(app: FastifyInstance, c: Container) {
  app.get('/groups', async (request) => {
    requireActive(request)
    return c.catalogManager.groups()
  })

  app.get('/disciplines', async (request) => {
    requireActive(request)
    return c.catalogManager.disciplines()
  })

  app.get('/agenda', async (request) => {
    const user = requireActive(request)
    const q = parse(agendaWithGroup, request.query)
    return c.agendaManager.agenda(user, new Date(q.from), new Date(q.to), q.groupId, q.scope)
  })

  app.get('/search', async (request) => {
    const user = requireActive(request)
    const { q } = parse(searchQuery, request.query)
    return c.searchManager.search(user, q)
  })

  app.post('/events/create', async (request) => {
    const user = requireActive(request)
    return c.eventManager.create(user, parse(createEventRequest, request.body))
  })

  app.post('/events/update', async (request) => {
    const user = requireActive(request)
    const { id } = parse(idQuery, request.query)
    return c.eventManager.update(user, id, parse(updateEventRequest, request.body))
  })

  app.post('/events/delete', async (request) => {
    const user = requireActive(request)
    const { id } = parse(idQuery, request.query)
    return c.eventManager.delete(user, id)
  })
}
