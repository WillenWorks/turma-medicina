import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  completeTaskRequest,
  createMaterialRequest,
  createTaskRequest,
  listTasksRequest,
  reviewAccessRequest,
  sessionKey,
  setRoleRequest,
  updateMaterialRequest,
  updateTaskRequest,
  uploadUrlRequest,
  upsertClassLogRequest,
} from '@turma/shared/schemas'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive, requireAdmin, requirePublisher } from '../plugins/auth'

const idQuery = z.object({ id: z.uuid('id is required') })

export function contentRoutes(app: FastifyInstance, c: Container) {
  // Tarefas ---------------------------------------------------------------------
  app.post('/tasks/list', async (request) => {
    const user = requireActive(request)
    return c.taskManager.list(user, parse(listTasksRequest, request.body))
  })

  app.post('/tasks/create', async (request) => {
    const user = requirePublisher(request)
    return c.taskManager.create(user, parse(createTaskRequest, request.body))
  })

  app.post('/tasks/update', async (request) => {
    const user = requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.taskManager.update(user, id, parse(updateTaskRequest, request.body))
  })

  app.post('/tasks/delete', async (request) => {
    const user = requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.taskManager.delete(user, id)
  })

  app.post('/tasks/restore', async (request) => {
    const user = requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.taskManager.restore(user, id)
  })

  app.post('/tasks/complete', async (request) => {
    const user = requireActive(request)
    const { id } = parse(idQuery, request.query)
    return c.taskManager.setDone(user, id, parse(completeTaskRequest, request.body).done)
  })

  // Diário de aula e materiais ------------------------------------------------------
  app.get('/sessions/notes', async (request) => {
    const user = requireActive(request)
    const { slotId, date } = parse(sessionKey, request.query)
    return c.notesManager.sessionNotes(user, slotId, date)
  })

  app.post('/class-logs/upsert', async (request) => {
    const user = requirePublisher(request)
    const body = parse(upsertClassLogRequest, request.body)
    return c.notesManager.upsertLog(user, body.slotId, body.date, body.summary)
  })

  app.get('/disciplines/detail', async (request) => {
    const user = requireActive(request)
    const { id } = parse(idQuery, request.query)
    return c.notesManager.disciplineDetail(user, id)
  })

  app.post('/materials/upload-url', async (request) => {
    requirePublisher(request)
    return c.materialManager.uploadUrl(parse(uploadUrlRequest, request.body))
  })

  app.post('/materials/create', async (request) => {
    const user = requirePublisher(request)
    return c.materialManager.create(user, parse(createMaterialRequest, request.body))
  })

  app.post('/materials/update', async (request) => {
    const user = requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.materialManager.update(user, id, parse(updateMaterialRequest, request.body))
  })

  app.post('/materials/delete', async (request) => {
    const user = requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.materialManager.delete(user, id)
  })

  app.post('/materials/restore', async (request) => {
    const user = requirePublisher(request)
    const { id } = parse(idQuery, request.query)
    return c.materialManager.restore(user, id)
  })

  /** Arquivo enviado: redireciona para um link assinado de 5 min (bucket privado, só quem está logado abre). */
  app.get('/materials/open', async (request, reply) => {
    requireActive(request)
    const { id } = parse(idQuery, request.query)
    return reply.redirect(await c.materialManager.openUrl(id))
  })

  app.get('/admin/storage', async (request) => {
    requireAdmin(request)
    return c.materialManager.usage()
  })

  app.post('/admin/storage/test', async (request) => {
    requireAdmin(request)
    return c.materialManager.selfTest()
  })

  // Painel do admin -------------------------------------------------------------
  app.get('/admin/access-requests', async (request) => {
    requireAdmin(request)
    return c.adminManager.accessRequests()
  })

  app.post('/admin/access-requests/review', async (request) => {
    const admin = requireAdmin(request)
    const { id } = parse(idQuery, request.query)
    return c.adminManager.review(admin, id, parse(reviewAccessRequest, request.body))
  })

  app.get('/admin/users', async (request) => {
    requireAdmin(request)
    return c.adminManager.usersList()
  })

  app.post('/admin/users/role', async (request) => {
    const admin = requireAdmin(request)
    const { id } = parse(idQuery, request.query)
    return c.adminManager.setRole(admin, id, parse(setRoleRequest, request.body).role)
  })

  app.post('/admin/users/unlink', async (request) => {
    const admin = requireAdmin(request)
    const { id } = parse(idQuery, request.query)
    return c.adminManager.unlink(admin, id)
  })

  app.post('/admin/users/revoke-sessions', async (request) => {
    const admin = requireAdmin(request)
    const { id } = parse(idQuery, request.query)
    return c.adminManager.revokeSessions(admin, id)
  })

  app.post('/admin/students/role', async (request) => {
    const admin = requireAdmin(request)
    const { id } = parse(idQuery, request.query)
    return c.adminManager.setStudentRole(admin, id, parse(setRoleRequest, request.body).role)
  })

  app.get('/admin/roster', async (request) => {
    requireAdmin(request)
    return c.adminManager.roster()
  })
}
