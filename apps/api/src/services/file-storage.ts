import { forCohort } from '../lib/cohort-url'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'

/** Para onde o navegador envia o arquivo (direto, sem passar pela Vercel nem pelo Render — spec 0009). */
export interface UploadTarget {
  url: string
  method: 'PUT'
  headers: Record<string, string>
}

export interface FileStorage {
  readonly enabled: boolean
  uploadTarget(path: string, mimeType: string): Promise<UploadTarget>
  downloadUrl(path: string, seconds: number): Promise<string>
  remove(path: string): Promise<void>
}

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/')

/** Supabase Storage pela API REST (bucket privado). Aceita a chave service_role ou a "secret key" nova. */
export class SupabaseFileStorage implements FileStorage {
  readonly enabled = true
  private readonly base: string

  constructor(
    url: string,
    private readonly key: string,
    private readonly bucket: string,
  ) {
    this.base = `${url.replace(/\/+$/, '')}/storage/v1`
  }

  private headers(extra: Record<string, string> = {}) {
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, ...extra }
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: this.headers(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!res.ok) {
      throw new Error(`Supabase Storage ${method} ${path.split('?')[0]} → ${res.status}: ${(await res.text()).slice(0, 300)}`)
    }
    return (await res.json()) as T
  }

  async uploadTarget(path: string, mimeType: string): Promise<UploadTarget> {
    const data = await this.call<{ url: string }>('POST', `/object/upload/sign/${this.bucket}/${encodePath(path)}`, {})
    return { url: `${this.base}${data.url}`, method: 'PUT', headers: { 'Content-Type': mimeType, 'x-upsert': 'false' } }
  }

  async downloadUrl(path: string, seconds: number): Promise<string> {
    const data = await this.call<{ signedURL: string }>('POST', `/object/sign/${this.bucket}/${encodePath(path)}`, { expiresIn: seconds })
    return `${this.base}${data.signedURL}`
  }

  async remove(path: string): Promise<void> {
    await this.call('DELETE', `/object/${this.bucket}`, { prefixes: [path] })
  }
}

/**
 * Disco local (desenvolvimento e VPS, `STORAGE_DRIVER=local`): guarda na pasta LOCAL_UPLOAD_DIR e usa as rotas
 * /dev-storage da própria API, com assinatura HMAC, como os links assinados do Supabase.
 */
export class LocalDiskStorage implements FileStorage {
  readonly enabled = true
  private readonly root: string

  constructor(
    dir: string,
    private readonly apiBase: string,
    private readonly secret: string,
  ) {
    this.root = resolve(dir)
  }

  sign(path: string, expires: number, action: 'put' | 'get'): string {
    return createHmac('sha256', this.secret).update(`${action}:${path}:${expires}`).digest('hex')
  }

  verify(path: string, expires: number, action: 'put' | 'get', signature: string): boolean {
    if (!Number.isFinite(expires) || expires < Date.now()) return false
    const expected = Buffer.from(this.sign(path, expires, action))
    const given = Buffer.from(signature)
    return expected.length === given.length && timingSafeEqual(expected, given)
  }

  private url(path: string, seconds: number, action: 'put' | 'get') {
    const expires = Date.now() + seconds * 1000
    const q = new URLSearchParams({ path, expires: String(expires), signature: this.sign(path, expires, action) })
    return `${forCohort(this.apiBase)}/dev-storage?${q}`
  }

  /** Caminho no disco, sem deixar escapar da pasta (o caminho já vem validado pelo padrão, mas por garantia). */
  file(path: string): string {
    const full = resolve(join(this.root, path))
    if (!full.startsWith(this.root + sep)) throw new Error('caminho fora da pasta de uploads')
    return full
  }

  async uploadTarget(path: string, mimeType: string): Promise<UploadTarget> {
    return { url: this.url(path, 600, 'put'), method: 'PUT', headers: { 'Content-Type': mimeType } }
  }

  async downloadUrl(path: string, seconds: number): Promise<string> {
    return this.url(path, seconds, 'get')
  }

  async write(path: string, data: Buffer): Promise<void> {
    const full = this.file(path)
    await mkdir(dirname(full), { recursive: true })
    await writeFile(full, data)
  }

  read(path: string): Promise<Buffer> {
    return readFile(this.file(path))
  }

  async remove(path: string): Promise<void> {
    await rm(this.file(path), { force: true })
  }
}

/** Sem credenciais em produção: upload desligado (a tela mostra só "colar link"). */
export class DisabledFileStorage implements FileStorage {
  readonly enabled = false
  uploadTarget(): Promise<UploadTarget> {
    return Promise.reject(new Error('armazenamento de arquivos desligado'))
  }
  downloadUrl(): Promise<string> {
    return Promise.reject(new Error('armazenamento de arquivos desligado'))
  }
  async remove(): Promise<void> {}
}

/** Envia, assina, baixa e apaga um arquivo minúsculo: confirma credenciais, bucket e links assinados. */
export async function storageSelfTest(storage: FileStorage, path: string): Promise<{ ok: boolean; step: string; detail?: string }> {
  if (!storage.enabled) return { ok: false, step: 'configuração', detail: 'Armazenamento desligado: configure STORAGE_DRIVER=local (VPS) ou SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.' }
  const body = `teste ${new Date().toISOString()}`
  let step = 'link de envio'
  try {
    const target = await storage.uploadTarget(path, 'text/plain')
    step = 'envio'
    const put = await fetch(target.url, { method: target.method, headers: target.headers, body })
    if (!put.ok) return { ok: false, step, detail: `${put.status} ${(await put.text()).slice(0, 200)}` }
    step = 'link de leitura'
    const url = await storage.downloadUrl(path, 60)
    step = 'leitura'
    const get = await fetch(url)
    const text = await get.text()
    if (!get.ok || text !== body) return { ok: false, step, detail: `${get.status} ${text.slice(0, 200)}` }
    step = 'remoção'
    await storage.remove(path)
    return { ok: true, step: 'concluído' }
  } catch (err) {
    return { ok: false, step, detail: err instanceof Error ? err.message.slice(0, 300) : 'erro' }
  }
}
