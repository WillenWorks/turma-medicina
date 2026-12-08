// Gera o par de chaves VAPID do push (spec 0013). Uso: npm run vapid -w @turma/api -- <arquivo-de-saída>
// A chave privada vai só para o Render (Environment); nunca para o git nem para conversas.
import { writeFileSync } from 'node:fs'
import { generateVAPIDKeys } from 'web-push'

const out = process.argv[2]
if (!out) {
  console.error('Informe o arquivo de saída, ex.: npm run vapid -w @turma/api -- C:/Users/voce/Desktop/vapid.txt')
  process.exit(1)
}
const { publicKey, privateKey } = generateVAPIDKeys()
writeFileSync(out, `VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\n`, { mode: 0o600 })
console.log(`Chaves gravadas em ${out}. Copie as duas linhas para o Render (Environment) e apague o arquivo depois.`)
