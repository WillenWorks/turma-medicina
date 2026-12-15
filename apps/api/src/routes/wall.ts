import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  acceptTermsRequest,
  addStudyGroupMembersRequest,
  createStudyGroupRequest,
  createWallPostRequest,
  muteWallRequest,
  pinWallPostRequest,
  reportWallPostRequest,
  resolveWallReportRequest,
  saveDivisionRequest,
  updateStudyGroupRequest,
  updateWallPostRequest,
  wallAttachmentUploadRequest,
  wallSpaceQuery,
} from '@turma/shared/schemas'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive } from '../plugins/auth'

const idQuery = z.object({ id: z.uuid('id is required') })
const optionalIdQuery = z.object({ id: z.uuid().optional() })
const POST_RATE_LIMIT = { max: 10, timeWindow: '1 minute' }
const SSE_HEARTBEAT_MS = 25_000

/** Mural dos grupos (spec 0018). Nada daqui entra no cache offline do site. */
export function wallRoutes(app: FastifyInstance, c: Container) {
  const noStore = { 'Cache-Control': 'no-store' }

  app.get('/walls', async (request, reply) => {
    reply.headers(noStore)
    return c.wallManager.spaces(requireActive(request))
  })

  app.post('/walls/accept-terms', async (request) => {
    await c.wallManager.acceptTerms(requireActive(request), parse(acceptTermsRequest, request.body).version)
    return { ok: true }
  })

  app.get('/walls/detail', async (request, reply) => {
    reply.headers(noStore)
    return c.wallManager.wall(requireActive(request), parse(wallSpaceQuery, request.query).space)
  })

  app.post('/walls/mute', async (request) => {
    const user = requireActive(request)
    await c.wallManager.setMuted(user, parse(wallSpaceQuery, request.query).space, parse(muteWallRequest, request.body).muted)
    return { ok: true }
  })

  app.get('/walls/stream', async (request, reply) => {
    const user = requireActive(request)
    const { space } = parse(wallSpaceQuery, request.query)
    let unsubscribe: (() => void) | null = null
    unsubscribe = await c.wallManager.subscribe(user, space, () => reply.raw.write('event: changed\ndata: {}\n\n'))
    reply.hijack()
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': c.config.WEB_ORIGIN,
      'Access-Control-Allow-Credentials': 'true',
    })
    reply.raw.write('retry: 5000\n\n')
    const heartbeat = setInterval(() => reply.raw.write(': ping\n\n'), SSE_HEARTBEAT_MS)
    request.raw.on('close', () => {
      clearInterval(heartbeat)
      unsubscribe?.()
    })
  })

  // Postagens ---------------------------------------------------------------------
  app.post('/walls/posts/create', { config: { rateLimit: POST_RATE_LIMIT } }, async (request) =>
    c.wallManager.createPost(requireActive(request), parse(createWallPostRequest, request.body)),
  )

  app.post('/walls/attachments/upload-url', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request) =>
    c.wallManager.attachmentUploadUrl(requireActive(request), parse(wallAttachmentUploadRequest, request.body)),
  )

  app.post('/walls/posts/update', async (request) => {
    const user = requireActive(request)
    await c.wallManager.updatePost(user, parse(idQuery, request.query).id, parse(updateWallPostRequest, request.body).body)
    return { ok: true }
  })

  app.post('/walls/posts/delete', async (request) => {
    await c.wallManager.deletePost(requireActive(request), parse(idQuery, request.query).id)
    return { ok: true }
  })

  app.post('/walls/posts/pin', async (request) => {
    const user = requireActive(request)
    await c.wallManager.pin(user, parse(idQuery, request.query).id, parse(pinWallPostRequest, request.body).pinned)
    return { ok: true }
  })

  app.post('/walls/posts/report', { config: { rateLimit: POST_RATE_LIMIT } }, async (request) => {
    const user = requireActive(request)
    await c.wallManager.report(user, parse(idQuery, request.query).id, parse(reportWallPostRequest, request.body))
    return { ok: true }
  })

  // Grupos de estudo --------------------------------------------------------------
  app.post('/study-groups/create', { config: { rateLimit: POST_RATE_LIMIT } }, async (request) =>
    c.wallManager.createStudyGroup(requireActive(request), parse(createStudyGroupRequest, request.body)),
  )

  app.post('/study-groups/update', async (request) => {
    const user = requireActive(request)
    await c.wallManager.updateStudyGroup(user, parse(idQuery, request.query).id, parse(updateStudyGroupRequest, request.body))
    return { ok: true }
  })

  app.post('/study-groups/add-members', async (request) => {
    const user = requireActive(request)
    await c.wallManager.addStudyGroupMembers(user, parse(idQuery, request.query).id, parse(addStudyGroupMembersRequest, request.body).studentIds)
    return { ok: true }
  })

  app.post('/study-groups/leave', async (request) => {
    await c.wallManager.leaveStudyGroup(requireActive(request), parse(idQuery, request.query).id)
    return { ok: true }
  })

  app.post('/study-groups/close', async (request) => {
    await c.wallManager.closeStudyGroup(requireActive(request), parse(idQuery, request.query).id)
    return { ok: true }
  })

  app.get('/study-groups/classmates', async (request) => {
    requireActive(request)
    return c.wallManager.classmates()
  })

  // Liderança: denúncias e divisões -----------------------------------------------
  app.get('/admin/wall-reports', async (request, reply) => {
    reply.headers(noStore)
    return c.wallManager.reports(requireActive(request))
  })

  app.post('/admin/wall-reports/resolve', async (request) => {
    const user = requireActive(request)
    await c.wallManager.resolveReport(user, parse(idQuery, request.query).id, parse(resolveWallReportRequest, request.body).action)
    return { ok: true }
  })

  app.get('/divisions', async (request) => c.wallManager.listDivisions(requireActive(request)))

  app.post('/divisions/save', async (request) => {
    const user = requireActive(request)
    return c.wallManager.saveDivision(user, parse(optionalIdQuery, request.query).id ?? null, parse(saveDivisionRequest, request.body))
  })

  app.post('/divisions/delete', async (request) => {
    await c.wallManager.deleteDivision(requireActive(request), parse(idQuery, request.query).id)
    return { ok: true }
  })
}
