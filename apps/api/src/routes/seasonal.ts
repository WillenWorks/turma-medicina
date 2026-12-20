import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { saveSeasonalMessageRequest, siteSettingsRequest } from '@turma/shared/schemas'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive, requireAdmin } from '../plugins/auth'

const idQuery = z.object({ id: z.uuid('id is required') })

/** Datas especiais (spec 0032): tema sazonal e mensagens programadas. */
export function seasonalRoutes(app: FastifyInstance, c: Container) {
  app.get('/site/settings', async (request) => {
    requireActive(request)
    return c.seasonalManager.settings()
  })

  app.get('/seasonal-messages/current', async (request) => {
    requireActive(request)
    return c.seasonalManager.current()
  })

  app.post('/admin/site-settings', async (request) => {
    const admin = requireAdmin(request)
    return c.seasonalManager.saveSettings(admin, parse(siteSettingsRequest, request.body))
  })

  app.get('/admin/seasonal-messages', async (request) => {
    requireAdmin(request)
    return c.seasonalManager.list()
  })

  app.post('/admin/seasonal-messages/create', async (request) => {
    const admin = requireAdmin(request)
    return c.seasonalManager.create(admin, parse(saveSeasonalMessageRequest, request.body))
  })

  app.post('/admin/seasonal-messages/update', async (request) => {
    requireAdmin(request)
    const { id } = parse(idQuery, request.query)
    return c.seasonalManager.update(id, parse(saveSeasonalMessageRequest, request.body))
  })

  app.post('/admin/seasonal-messages/delete', async (request) => {
    requireAdmin(request)
    const { id } = parse(idQuery, request.query)
    return c.seasonalManager.remove(id)
  })

  app.post('/admin/seasonal-messages/preview-push', async (request) => {
    const admin = requireAdmin(request)
    const { id } = parse(idQuery, request.query)
    return c.seasonalManager.previewPush(admin, id)
  })
}
