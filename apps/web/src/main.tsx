import { GoogleOAuthProvider } from '@react-oauth/google'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ME_KEY } from './auth/useMe'
import { ApiError } from './lib/api'
import { setupOfflineCache } from './lib/offline-cache'
import { setupPwa } from './lib/pwa'
import './styles.css'

/**
 * Sessão encerrada em outro lugar (troca de senha, "Desconectar outros aparelhos", admin): na primeira chamada
 * recusada, volta para a tela de entrada em vez de seguir mostrando a cópia guardada.
 */
const onSessionLost = (err: unknown) => {
  if (err instanceof ApiError && err.code === 'UNAUTHENTICATED') queryClient.setQueryData(ME_KEY, null)
}

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onSessionLost }),
  mutationCache: new MutationCache({ onError: onSessionLost }),
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: true },
    // Sem internet a ação falha na hora com mensagem clara, em vez de ficar parada e ser enviada depois.
    mutations: { networkMode: 'always' },
  },
})
// O TanStack Query começa supondo internet; quem abre o app já sem rede precisa ver a cópia guardada, não erro.
onlineManager.setOnline(navigator.onLine)
setupOfflineCache(queryClient)
setupPwa()

const root = document.getElementById('root')
if (!root) throw new Error('#root não encontrado')

createRoot(root).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </GoogleOAuthProvider>
  </StrictMode>,
)
