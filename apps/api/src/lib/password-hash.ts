import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'

/** OWASP (scrypt): N=2^14, r=8, p=5 → ~16 MiB por cálculo; cabe folgado na instância free do Render. */
const PARAMS = { N: 2 ** 14, r: 8, p: 5 }
const KEY_LENGTH = 32
const SALT_BYTES = 16
const MAX_MEMORY = 64 * 1024 * 1024
/** Limites do que aceitamos ler de um hash guardado (evita hash adulterado travar o servidor). */
const MAX_N = 2 ** 17
const MAX_P = 16

function derive(password: string, salt: Buffer, o: { N: number; r: number; p: number }): Promise<Buffer> {
  const options: ScryptOptions = { N: o.N, r: o.r, p: o.p, maxmem: MAX_MEMORY }
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, options, (err, key) => (err ? reject(err) : resolve(key)))
  })
}

/** Formato `scrypt$N$r$p$sal$hash` (base64url): dá para subir o custo depois sem invalidar senhas antigas. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const key = await derive(password, salt, PARAMS)
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64url'), key.toString('base64url')].join('$')
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, n, r, p, salt, hash] = stored.split('$')
  const o = { N: Number(n), r: Number(r), p: Number(p) }
  if (kind !== 'scrypt' || !salt || !hash || !Number.isInteger(o.N) || o.N < 2 || o.N > MAX_N || o.r < 1 || o.r > 16 || o.p < 1 || o.p > MAX_P) {
    return false
  }
  const expected = Buffer.from(hash, 'base64url')
  if (expected.length !== KEY_LENGTH) return false
  const actual = await derive(password, Buffer.from(salt, 'base64url'), o).catch(() => null)
  return actual !== null && timingSafeEqual(actual, expected)
}

let dummy: Promise<string> | null = null
/** Para e-mail sem conta: roda o mesmo cálculo, assim o tempo de resposta não revela quem tem conta. */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummy ??= hashPassword('senha-que-nao-existe')
  await verifyPassword(password, await dummy)
}
