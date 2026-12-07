import { whatsappShareUrl, whatsappText } from '@turma/shared'

/** Abre o WhatsApp com a mensagem pronta; quem publica escolhe o grupo da turma. */
export function WhatsAppButton({ title, when, body, path, compact = false }: { title: string; when?: string | null; body?: string | null; path: string; compact?: boolean }) {
  const href = whatsappShareUrl(whatsappText({ title, when, body, link: `${window.location.origin}${path}` }))
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className={`btn border border-[#25D366]/50 text-[#128C7E] hover:bg-[#25D366]/10 ${compact ? 'min-h-9 px-2 text-sm' : 'text-sm'}`}
      aria-label={`Postar no WhatsApp: ${title}`}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="currentColor">
        <path d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-.9 1.2-.3.2-.6.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.1 1.1 0 0 0-.8.4 3.4 3.4 0 0 0-1 2.5 5.9 5.9 0 0 0 1.2 3.1 13.5 13.5 0 0 0 5.2 4.6c1.9.8 2.7.9 3.6.7a3.1 3.1 0 0 0 2-1.4 2.5 2.5 0 0 0 .2-1.4c-.1-.1-.3-.2-.6-.3ZM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.3a8.3 8.3 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.3 8.3 0 1 1 12 20.3Z" />
      </svg>
      {!compact && 'Postar no WhatsApp'}
    </a>
  )
}
