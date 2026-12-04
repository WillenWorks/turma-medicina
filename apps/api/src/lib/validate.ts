import type { z } from 'zod'
import { AppError } from './errors'

const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data ?? {})
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.map(String).map(toSnake).join('.'), message: i.message }))
    throw new AppError('VALIDATION', details[0]?.message ?? 'Dados inválidos.', details)
  }
  return result.data
}
