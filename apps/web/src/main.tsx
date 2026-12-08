import { GoogleOAuthProvider } from '@react-oauth/google'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { setupOfflineCache } from './lib/offline-cache'
import { setupPwa } from './lib/pwa'
import './styles.css'

const queryClient = new QueryClient({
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
