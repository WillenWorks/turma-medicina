import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  addWorkGroupMembersRequest,
  copyWorkGroupRequest,
  createSlotRequest,
  createWorkGroupRequest,
  removeSlotRequest,
  removeWorkGroupMemberRequest,
  sessionKey,
  sessionWearItemsRequest,
  slotWearItemsRequest,
  updateSessionRequest,
  updateSlotRequest,
} from '@turma/shared/schemas'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive, requirePublisher } from '../plugins/auth'

const idQuery = z.object({ id: z.uuid('id is required') })
const SSE_HEARTBEAT_MS = 25_000

export function scheduleRoutes(app: FastifyInstance, c: Container) {
  // Grade semanal ---------------------------------------------------------------
  app.get('/schedule/slots', async (request) => {
    requireActive(request)
    return c.scheduleManager.listSlots()
  })

  app.post('/schedule/slots/create', async (request) => {
    requirePublisher(request)
    return c.scheduleManager.createSlot(parse(createSlotRequest, request.body))
  })

  app.post('/schedule/slots/update', async (request) => {
    requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.scheduleManager.updateSlot(id, parse(updateSlotRequest, request.body))
  })

  app.post('/schedule/slots/wear-items', async (request) => {
    requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.scheduleManager.setWearItems(id, parse(slotWearItemsRequest, request.body).wearItems)
  })

  app.post('/schedule/slots/delete', async (request) => {
    requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.scheduleManager.removeSlot(id, parse(removeSlotRequest, request.body).effectiveFrom)
  })

  // Uma aula específica (ocorrência) ------------------------------------------
  app.get('/sessions/detail', async (request) => {
    const user = requireActive(request)
    const { slotId, date } = parse(sessionKey, request.query)
    return c.sessionManager.detail(user, slotId, date)
  })

  app.post('/sessions/update', async (request) => {
    const user = requirePublisher(request)
    return c.sessionManager.updateSession(user, parse(updateSessionRequest, request.body))
  })

  app.post('/sessions/wear-items', async (request) => {
    const user = requirePublisher(request)
    return c.sessionManager.setWearItems(user, parse(sessionWearItemsRequest, request.body))
  })

  /** Server-Sent Events: avisa a tela da aula quando grupos ou exceções mudam. */
  app.get('/sessions/stream', async (request, reply) => {
    requireActive(request)
    const { slotId, date } = parse(sessionKey, request.query)
    const sessionId = await c.sessionManager.sessionIdFor(slotId, date)

    reply.hijack()
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': c.config.WEB_ORIGIN,
      'Access-Control-Allow-Credentials': 'true',
    })
    reply.raw.write('retry: 3000\n\n')
    const unsubscribe = c.sessionManager.subscribe(sessionId, () => reply.raw.write('event: changed\ndata: {}\n\n'))
    const heartbeat = setInterval(() => reply.raw.write(': ping\n\n'), SSE_HEARTBEAT_MS)
    request.raw.on('close', () => {
      clearInterval(heartbeat)
      unsubscribe()
    })
  })

  // Grupos de trabalho ----------------------------------------------------------
  app.post('/work-groups/create', async (request) => {
    const user = requireActive(request)
    return c.sessionManager.createGroup(user, parse(createWorkGroupRequest, request.body))
  })

  app.post('/work-groups/add-members', async (request) => {
    const user = requireActive(request)
    const body = parse(addWorkGroupMembersRequest, request.body)
    return c.sessionManager.addMembers(user, body.groupId, body.studentIds)
  })

  app.post('/work-groups/remove-member', async (request) => {
    const user = requireActive(request)
    const body = parse(removeWorkGroupMemberRequest, request.body)
    return c.sessionManager.removeMember(user, body.groupId, body.studentId)
  })

  app.post('/work-groups/copy', async (request) => {
    const user = requireActive(request)
    const body = parse(copyWorkGroupRequest, request.body)
    return c.sessionManager.copyGroup(user, body.fromGroupId, body.slotId, body.date)
  })
}
