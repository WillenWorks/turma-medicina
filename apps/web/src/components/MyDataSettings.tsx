import { useMutation } from '@tanstack/react-query'
import { Download, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api, apiUrl } from '../lib/api'
import { FormError } from './Dialog'

/** Direitos do titular (spec 0029): baixar meus dados e excluir minha conta. */
export function MyDataSettings() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const del = useMutation({
    mutationFn: () => api.post('/account/delete', { confirmation: text }),
    // Sem conta, volta para a tela de entrada do zero.
    onSuccess: () => window.location.assign('/'),
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    del.mutate()
  }

  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="text-ink-muted">Um arquivo com tudo o que o site guarda sobre você: conta, matrícula, turmas, tarefas marcadas, comentários, postagens e mais.</p>
        <a href={apiUrl('/account/export').toString()} className="btn-ghost mt-2" download>
          <Download size={18} aria-hidden /> Baixar meus dados
        </a>
      </div>
      <div className="border-t border-line pt-4">
        {!open ? (
          <button type="button" className="btn-ghost text-danger" onClick={() => setOpen(true)}>
            <Trash2 size={18} aria-hidden /> Excluir minha conta
          </button>
        ) : (
          <form onSubmit={submit} className="space-y-2">
            <p className="font-semibold">O que acontece ao excluir:</p>
            <ul className="list-disc space-y-1 pl-5 text-ink-muted">
              <li>Sua conta, senha, aparelhos conectados, marcações, compromissos pessoais e notificações são apagados.</li>
              <li>Seus comentários e postagens no mural têm o texto apagado.</li>
              <li>O que você publicou para a turma como liderança (provas, tarefas, materiais) continua, sem o seu nome.</li>
              <li>Seu nome continua na lista de alunos da turma, que vem da instituição. Você pode criar uma conta nova depois.</li>
              <li>Não dá para desfazer.</li>
            </ul>
            <label className="label" htmlFor="del-confirm">Digite EXCLUIR para confirmar</label>
            <input id="del-confirm" className="field" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
            <FormError error={del.error} />
            <div className="flex gap-2">
              <button type="submit" className="btn bg-danger text-white" disabled={text.trim().toUpperCase() !== 'EXCLUIR' || del.isPending}>
                {del.isPending ? 'Excluindo…' : 'Excluir minha conta'}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancelar</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
