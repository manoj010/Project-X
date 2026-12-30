import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Trash2 } from 'lucide-react'

type Props = { title: string; message: string; confirmLabel: string; requireText?: string; icon?: ReactNode; onConfirm: () => void; onCancel: () => void }

// A native modal <dialog> handles focus trapping, Escape and the inert background.
export function ConfirmDialog({ title, message, confirmLabel, requireText, icon = <Trash2 size={20}/>, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [typed, setTyped] = useState('')
  const ready = !requireText || typed === requireText

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (ready) onConfirm()
  }

  return <dialog ref={ref} className="confirm-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-message" onCancel={event => { event.preventDefault(); onCancel() }} onClick={event => { if (event.target === event.currentTarget) onCancel() }}>
    <form onSubmit={submit}>
      <span className="confirm-icon">{icon}</span>
      <h2 id="confirm-title">{title}</h2>
      <p id="confirm-message">{message}</p>
      {requireText && <label>Type {requireText} to confirm<input value={typed} onChange={event => setTyped(event.target.value)} autoComplete="off" spellCheck={false} autoFocus/></label>}
      <footer><button type="button" className="confirm-cancel" onClick={onCancel} autoFocus={!requireText}>Cancel</button><button type="submit" className="confirm-action" disabled={!ready}>{confirmLabel}</button></footer>
    </form>
  </dialog>
}
