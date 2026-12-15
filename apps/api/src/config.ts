import { resolve } from 'node:path'
import { config as loadEnv } from 'dotenv'
import { z } from 'zod'
import { isProductionOrigin } from './lib/demo-rules'

loadEnv({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true })

const csv = z
  .string()
  .default('')
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().default(3333),
  /** Render e afins informam a porta por PORT. */
  PORT: z.coerce.number().int().optional(),
  /** Local: só a própria máquina. Em servidor: 0.0.0.0. */
  HOST: z.string().default('127.0.0.1'),
  /** Supabase exige SSL. */
  DATABASE_SSL: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  /** Endereço público da API (usado no link de assinatura da agenda). */
  PUBLIC_API_URL: z.string().default('http://localhost:3333'),
  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET precisa de 16+ caracteres'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(60),
  ALLOWED_EMAIL_DOMAIN: z.string().default('unifacvest.edu.br'),
  ADMIN_EMAILS: csv,
  LIDER_EMAILS: csv,
  VICE_LIDER_EMAILS: csv,
  DEV_LOGIN_ENABLED: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  /** Homologação (dev.memorymed.cloud, só dados fictícios): entrar sem e-mail. Nunca na produção (lib/demo-rules). */
  DEMO_LOGIN_ENABLED: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  /** Multi-tenant (spec 0022): <slug>.TENANT_BASE_DOMAIN escolhe a turma; outros endereços usam DEFAULT_COHORT_SLUG. */
  TENANT_BASE_DOMAIN: z.string().default('memorymed.cloud'),
  DEFAULT_COHORT_SLUG: z.string().default('t1'),
  /** Papel sem BYPASSRLS que a API assume em cada conexão (VPS: turma_rls). Vazio = sem RLS (só no computador). */
  DB_RLS_ROLE: z.string().default(''),
  /** Cadastro self-service de turma (spec 0023): liga a página /criar-turma no endereço da plataforma. */
  COHORT_SIGNUP_ENABLED: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  /** Quem aprova os pedidos de turma (dono da plataforma). */
  PLATFORM_ADMIN_EMAILS: csv,
  /** Acesso geral da plataforma de testes (ex.: AdminMed): vazio = desligado. Senha definida no primeiro acesso. */
  GENERAL_ACCESS_LOGIN: z.string().default(''),
  /** Código exigido só para definir a senha geral pela primeira vez. */
  GENERAL_ACCESS_SETUP_TOKEN: z.string().default(''),
  GOOGLE_CLIENT_ID: z.string().default(''),
  /** Preferido: API HTTPS do Brevo (portas SMTP costumam ser bloqueadas em hospedagem gratuita). */
  BREVO_API_KEY: z.string().default(''),
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().default(465),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  MAIL_FROM: z.string().default(''),
  /** Supabase Storage (spec 0009): sem as duas, o envio de arquivos fica desligado (só links). */
  SUPABASE_URL: z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(''),
  STORAGE_BUCKET: z.string().default('materiais'),
  /** auto (Supabase se configurado; disco só em dev) | supabase | local (VPS: pasta num volume) | off. */
  STORAGE_DRIVER: z.enum(['auto', 'supabase', 'local', 'off']).default('auto'),
  /** Push (spec 0013): gerar com `npm run vapid -w @turma/api`. Sem as chaves, push fica desligado. */
  VAPID_PUBLIC_KEY: z.string().default(''),
  VAPID_PRIVATE_KEY: z.string().default(''),
  /** Contato do remetente exigido pelos serviços de push (endereço do site ou mailto:). Padrão: WEB_ORIGIN. */
  VAPID_SUBJECT: z.string().default(''),
  /** Pasta dos arquivos quando o armazenamento é local (desenvolvimento ou VPS). */
  LOCAL_UPLOAD_DIR: z.string().default(resolve(import.meta.dirname, '../../../data/uploads')),
})

export type AppConfig = z.infer<typeof schema>

export function loadConfig(): AppConfig {
  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`Configuração inválida no .env:\n${issues}`)
  }
  if (parsed.data.DEMO_LOGIN_ENABLED && isProductionOrigin(parsed.data.WEB_ORIGIN)) {
    throw new Error('Configuração inválida no .env:\n  - DEMO_LOGIN_ENABLED: nunca ligar na produção')
  }
  return parsed.data
}

export const APP_TZ = 'America/Sao_Paulo'
