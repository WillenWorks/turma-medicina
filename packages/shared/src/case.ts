// A API fala snake_case (convenção da casa); o código TypeScript usa camelCase.

type Json = unknown

const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
const toCamel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())

function convert(value: Json, fn: (k: string) => string): Json {
  if (Array.isArray(value)) {
    return value.map((v) => convert(v, fn))
  }
  if (value instanceof Date) {
    return value
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [fn(k), convert(v, fn)]))
  }
  return value
}

export const keysToSnake = (value: Json) => convert(value, toSnake)
export const keysToCamel = (value: Json) => convert(value, toCamel)
