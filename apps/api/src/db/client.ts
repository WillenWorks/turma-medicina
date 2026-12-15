import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { currentCohortId } from '../lib/tenant-context'
import * as schema from './schema'

// Supabase usa certificado próprio; a conexão continua criptografada.
export const sslOption = (enabled: boolean) => (enabled ? { rejectUnauthorized: false } : undefined)

export interface TenantOptions {
  /** Papel sem BYPASSRLS assumido em cada conexão (as políticas da 0022 passam a valer). null = sem troca de papel. */
  rlsRole: string | null
  /** Turma usada quando não há contexto (só testes e scripts; a API em produção não tem). */
  fallbackCohortId: string | null
}

const NO_TENANT: TenantOptions = { rlsRole: null, fallbackCohortId: null }

/**
 * Pool que, a cada conexão emprestada, grava a turma do contexto em `app.cohort_id` (vazio sem contexto — nunca fica
 * o valor da requisição anterior) e, na primeira vez, assume o papel com RLS. O Drizzle usa `query` (consultas
 * soltas) e `connect` (transações): os dois passam por aqui.
 */
export class TenantPool extends pg.Pool {
  tenant: TenantOptions = NO_TENANT
  private readonly prepared = new WeakSet<pg.PoolClient>()

  private async prepare(client: pg.PoolClient): Promise<void> {
    const cohort = currentCohortId() ?? this.tenant.fallbackCohortId ?? ''
    const role = this.tenant.rlsRole
    if (role && !this.prepared.has(client)) {
      await client.query("SELECT set_config('role', $1, false), set_config('app.cohort_id', $2, false)", [role, cohort])
      this.prepared.add(client)
    } else {
      await client.query("SELECT set_config('app.cohort_id', $1, false)", [cohort])
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override connect(callback?: any): any {
    const promise = super.connect().then(async (client) => {
      try {
        await this.prepare(client)
        return client
      } catch (err) {
        client.release(err as Error)
        throw err
      }
    })
    if (typeof callback === 'function') {
      promise.then((client) => callback(undefined, client, () => client.release()), (err: unknown) => callback(err))
      return undefined
    }
    return promise
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override query(...args: any[]): any {
    if (typeof args[args.length - 1] === 'function') {
      throw new Error('TenantPool.query não aceita callback; use a forma com Promise.')
    }
    return (this.connect() as Promise<pg.PoolClient>).then(async (client) => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const result = await (client.query as any)(...args)
        client.release()
        return result
      } catch (err) {
        client.release()
        throw err
      }
    })
  }
}

export function createDb(databaseUrl: string, ssl = false) {
  const pool = new TenantPool({ connectionString: databaseUrl, max: 10, ssl: sslOption(ssl) })
  return { db: drizzle(pool, { schema }), pool }
}

export type Db = ReturnType<typeof createDb>['db']
