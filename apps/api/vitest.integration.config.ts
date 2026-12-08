// Testes de integração contra Postgres de verdade (spec 0015). Rodar com: npm run test:int
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/integration/**/*.int.test.ts'],
    environment: 'node',
    globalSetup: ['test/integration/global-setup.ts'],
    // Um banco só para todos: arquivos em sequência, sem paralelismo.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: 'development', // mailer de console e arquivos locais, como no computador
      DATABASE_URL: 'postgresql://definido-pelo-global-setup/x',
      SESSION_SECRET: 'segredo-de-teste-com-mais-de-16',
      BREVO_API_KEY: '',
      SMTP_USER: '',
      VAPID_PUBLIC_KEY: '',
      VAPID_PRIVATE_KEY: '',
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
    },
  },
})
