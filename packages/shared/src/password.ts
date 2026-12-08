/** Regras de senha (spec 0017, NIST 800-63B): comprimento manda; nada de "1 símbolo + 1 maiúscula". */
export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 128
/** Tirando nome, e-mail e palavras óbvias, precisa sobrar pelo menos isso de letras/números. */
const MIN_LEFTOVER = 6
const MIN_TOKEN = 3

const COMMON_PASSWORDS = new Set([
  '1234567890', '0123456789', '12345678910', '0987654321', '1111111111', '1234512345', '1122334455',
  'qwertyuiop', 'qwertyuiop1', 'asdfghjkl', 'asdfghjklç', 'zxcvbnm123', '1q2w3e4r5t', 'q1w2e3r4t5', 'qazwsxedc',
  'password', 'password1', 'password123', 'passw0rd', 'iloveyou', 'abcdefghij', 'abc1234567', 'aaaaaaaaaa',
  'senhasenha', 'minhasenha', 'senha12345', 'senha123456', 'mudar123', 'trocar123', 'teamo123456', 'euteamo123',
  'flamengo', 'corinthians', 'palmeiras', 'gremio', 'internacional', 'avai', 'figueirense',
])

/** Palavras que qualquer um tentaria para alguém desta turma. */
const OBVIOUS_WORDS = [
  'medicina', 'medico', 'medica', 'unifacvest', 'facvest', 'lages', 'turma', 'aluno', 'aluna', 'senha', 'password',
  'faculdade', 'estudante', 'qwerty', 'abcdef', 'admin', 'teste', 'brasil', 'jesus', 'deus', 'amor',
]

const KEYBOARD_ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'abcdefghijklmnopqrstuvwxyz']

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/** "willen.leolatto.aluno@unifacvest.edu.br" + "Willen Leolatto" → ["willen", "leolatto", …]. */
function personalTokens(name: string, email: string): string[] {
  const local = email.split('@')[0] ?? ''
  return [...fold(name).split(/[^a-z0-9]+/), ...fold(local).split(/[^a-z0-9]+/)].filter((t) => t.length >= MIN_TOKEN)
}

/** Sequência ou repetição pura: "abcdefghij", "9876543210", "aaaaaaaaaa", "qwertyuiop". */
function isSequence(s: string): boolean {
  if (new Set(s).size <= 2) return true
  const row = KEYBOARD_ROWS.find((r) => r.includes(s) || [...r].reverse().join('').includes(s))
  return Boolean(row)
}

export interface PasswordOwner {
  name: string
  email: string
}

/** Devolve o motivo (para mostrar à pessoa) ou `null` se a senha serve. */
export function passwordProblem(password: string, owner: PasswordOwner): string | null {
  const length = [...password].length
  if (length < PASSWORD_MIN_LENGTH) return `Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`
  if (length > PASSWORD_MAX_LENGTH) return `Use no máximo ${PASSWORD_MAX_LENGTH} caracteres.`

  const folded = fold(password)
  const compact = folded.replace(/[^a-z0-9]/g, '')
  if (COMMON_PASSWORDS.has(folded) || COMMON_PASSWORDS.has(compact) || isSequence(compact)) {
    return 'Essa senha é muito comum. Uma frase curta funciona bem (ex.: "cafe forte antes da anatomia").'
  }

  let leftover = compact
  for (const token of [...personalTokens(owner.name, owner.email), ...OBVIOUS_WORDS].sort((a, b) => b.length - a.length)) {
    leftover = leftover.split(token).join('')
  }
  if (leftover.length < MIN_LEFTOVER || isSequence(leftover)) {
    return 'Fácil de adivinhar: evite seu nome, e-mail e palavras como "medicina" com números no fim.'
  }
  return null
}
