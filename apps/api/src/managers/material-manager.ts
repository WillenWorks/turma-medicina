import { randomUUID } from 'node:crypto'
import { checkUpload, MAX_UPLOAD_BYTES, storagePathFor, uploadMimeType } from '@turma/shared'
import type { CreateMaterialRequest, UpdateMaterialRequest, UploadUrlRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { parseMaterialUrl } from '../lib/material-url'
import { purgeCutoff } from '../lib/history-rules'
import { quotaError, STORAGE_PATH_PATTERN, STORAGE_QUOTA_BYTES } from '../lib/storage-rules'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultMaterialRepository } from '../repositories/material-repository'
import type { DefaultTaskRepository } from '../repositories/task-repository'
import type { UserRow } from '../repositories/types'
import { storageSelfTest, type FileStorage } from '../services/file-storage'
import { assertRestorable, type HistoryManager } from './history-manager'
import type { SessionManager } from './session-manager'

/** Links assinados de download valem pouco: quem abre já está logado; o link não deve circular. */
const DOWNLOAD_LINK_SECONDS = 300
const PURGE_BATCH = 50

/** Materiais: links (Drive ou site) e arquivos pequenos no Storage (spec 0009). */
export class MaterialManager {
  constructor(
    private readonly materialRepo: DefaultMaterialRepository,
    private readonly taskRepo: DefaultTaskRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly sessionManager: SessionManager,
    private readonly storage: FileStorage,
    private readonly history?: HistoryManager,
    private readonly log: { error: (obj: unknown, msg: string) => void } = console,
  ) {}

  async uploadUrl(input: UploadUrlRequest) {
    if (!this.storage.enabled) {
      throw new AppError('VALIDATION', 'Envio de arquivos ainda não está ligado. Cole o link do Drive.')
    }
    const problem = checkUpload({ name: input.fileName, size: input.sizeBytes, type: input.mimeType })
    if (problem) {
      throw new AppError('VALIDATION', problem, [{ field: 'file', message: problem }])
    }
    const full = quotaError(await this.materialRepo.storageUsage(), input.sizeBytes)
    if (full) {
      throw new AppError('VALIDATION', full)
    }
    if (input.disciplineId && !(await this.catalogRepo.disciplineExists(input.disciplineId))) {
      throw new AppError('VALIDATION', 'Disciplina não encontrada.', [{ field: 'discipline_id', message: 'não existe' }])
    }
    const mimeType = uploadMimeType({ name: input.fileName, type: input.mimeType }) ?? 'application/octet-stream'
    const storagePath = storagePathFor(input.disciplineId ?? null, randomUUID(), input.fileName)
    const target = await this.storage.uploadTarget(storagePath, mimeType)
    // Cabeçalhos não vão na resposta: a borda converte chaves para snake_case. O site envia Content-Type = mimeType.
    return { url: target.url, storagePath, mimeType }
  }

  async create(user: UserRow, input: CreateMaterialRequest) {
    let disciplineId = input.disciplineId ?? null
    if (input.slotId && input.sessionDate) {
      const slot = await this.sessionManager.requireOccurrence(input.slotId, input.sessionDate)
      disciplineId ??= slot.disciplineId
    }
    if (input.taskId) {
      const task = await this.taskRepo.byId(input.taskId)
      if (!task) {
        throw new AppError('VALIDATION', 'Tarefa não encontrada.', [{ field: 'task_id', message: 'não existe' }])
      }
      disciplineId ??= task.disciplineId
    }
    if (disciplineId && !(await this.catalogRepo.disciplineExists(disciplineId))) {
      throw new AppError('VALIDATION', 'Disciplina não encontrada.', [{ field: 'discipline_id', message: 'não existe' }])
    }
    const place = { disciplineId, slotId: input.slotId ?? null, sessionDate: input.sessionDate ?? null, taskId: input.taskId ?? null, createdBy: user.id }

    if (input.storagePath) {
      // Só aceitamos caminhos que a própria API gerou em /materials/upload-url.
      if (!STORAGE_PATH_PATTERN.test(input.storagePath) || (input.sizeBytes ?? 0) > MAX_UPLOAD_BYTES) {
        throw new AppError('VALIDATION', 'Arquivo inválido. Envie de novo.', [{ field: 'storage_path', message: 'inválido' }])
      }
      const id = await this.materialRepo.insert({
        ...place,
        title: input.title,
        url: null,
        kind: 'file',
        category: input.category ?? 'outros',
        storagePath: input.storagePath,
        fileName: input.fileName ?? null,
        sizeBytes: input.sizeBytes ?? null,
        mimeType: input.mimeType ?? null,
      })
      await this.history?.record(user, 'material', id, 'created')
      return { id }
    }

    const url = input.url ?? ''
    const parsed = parseMaterialUrl(url)
    const id = await this.materialRepo.insert({
      ...place,
      title: input.title,
      url,
      kind: parsed.kind,
      driveFileId: parsed.driveFileId,
      category: input.category ?? (parsed.kind === 'drive_folder' ? 'pastas' : 'outros'),
    })
    await this.history?.record(user, 'material', id, 'created')
    return { id }
  }

  async update(user: UserRow, id: string, input: UpdateMaterialRequest) {
    const material = await this.require(id)
    const isFile = material.kind === 'file'
    const url = isFile ? null : (input.url ?? material.url ?? '')
    const parsed = url ? parseMaterialUrl(url) : { kind: 'file', driveFileId: null }
    await this.materialRepo.update(id, { title: input.title, category: input.category, url, kind: parsed.kind, driveFileId: parsed.driveFileId })
    if (this.history) {
      const before = this.history.describeMaterial(material)
      await this.history.recordUpdate(user, 'material', id, before, this.history.describeMaterial({ ...material, title: input.title, category: input.category, url }))
    }
    return { id }
  }

  /** O arquivo continua no Storage até passar o prazo de desfazer; `purgeDeletedFiles` remove depois. */
  async delete(user: UserRow, id: string) {
    await this.require(id)
    await this.materialRepo.softDelete(id)
    await this.history?.record(user, 'material', id, 'deleted')
    return { deleted: true }
  }

  async restore(user: UserRow, id: string) {
    const material = await this.materialRepo.byIdAny(id)
    if (!material) {
      throw new AppError('NOT_FOUND', 'Material não encontrado.')
    }
    assertRestorable(material.deletedAt)
    if (material.filePurgedAt) {
      throw new AppError('VALIDATION', 'O arquivo já foi removido. Envie de novo.')
    }
    await this.materialRepo.restore(id)
    await this.history?.record(user, 'material', id, 'restored')
    return { restored: true }
  }

  /** Processo periódico: tira do Storage os arquivos apagados há mais de 10 min (não dá mais para desfazer). */
  async purgeDeletedFiles(now = new Date()): Promise<number> {
    if (!this.storage.enabled) return 0
    const rows = await this.materialRepo.filesToPurge(purgeCutoff(now), PURGE_BATCH)
    let purged = 0
    for (const row of rows) {
      try {
        if (row.storagePath) await this.storage.remove(row.storagePath)
        await this.materialRepo.markPurged(row.id)
        purged++
      } catch (err) {
        // Fica para a próxima rodada; um arquivo com problema não trava os outros.
        this.log.error({ err, materialId: row.id }, 'falha ao remover arquivo apagado do Storage')
      }
    }
    return purged
  }

  /** Link assinado de curta duração para abrir o arquivo (o bucket é privado). */
  async openUrl(id: string): Promise<string> {
    const material = await this.require(id)
    if (material.kind !== 'file' || !material.storagePath) {
      if (material.url) return material.url
      throw new AppError('NOT_FOUND', 'Material sem arquivo.')
    }
    return this.storage.downloadUrl(material.storagePath, DOWNLOAD_LINK_SECONDS)
  }

  async usage() {
    return { enabled: this.storage.enabled, usedBytes: await this.materialRepo.storageUsage(), limitBytes: STORAGE_QUOTA_BYTES }
  }

  /** Teste de ponta a ponta do Storage para o admin (botão no painel). */
  selfTest() {
    return storageSelfTest(this.storage, storagePathFor(null, randomUUID(), 'teste.txt'))
  }

  private async require(id: string) {
    const material = await this.materialRepo.byId(id)
    if (!material) {
      throw new AppError('NOT_FOUND', 'Material não encontrado.')
    }
    return material
  }
}
