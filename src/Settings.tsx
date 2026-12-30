import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { Download, FileText, ShieldCheck, Trash2, Wifi, WifiOff } from 'lucide-react'
import { supabase } from './supabase'
import { downloadJson } from './workspaceUtils'
import { fetchAll } from './notes'
import { ConfirmDialog } from './ConfirmDialog'

export function Settings({ user, onAccountDeleted, lead }: { user: User; onAccountDeleted: () => Promise<void>; lead?: ReactNode }) {
  const [online, setOnline] = useState(navigator.onLine)
  const [legal, setLegal] = useState<'privacy' | 'terms'>('privacy')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update); window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])

  async function exportWorkspace() {
    const client = supabase
    if (!client || busy) return
    setBusy(true); setMessage('')
    try {
      const notes = await fetchAll((from, to) => client.from('notes').select('*').eq('user_id', user.id).order('created_at').order('id').range(from, to))
      downloadJson(`project-x-backup-${new Date().toISOString().slice(0, 10)}.json`, { format: 'project-x-backup', version: 2, exported_at: new Date().toISOString(), notes })
      setMessage('Workspace backup downloaded.')
    } catch { setMessage('The workspace export could not be created.') }
    setBusy(false)
  }

  async function deleteAccount() {
    if (!supabase || busy) return
    setConfirming(false)
    setBusy(true); setMessage('')
    const { error } = await supabase.rpc('delete_own_account')
    if (error) { setMessage('Your account could not be deleted. Please try again.'); setBusy(false); return }
    await onAccountDeleted()
  }

  return <main className="settings-page">
    <article className="settings-content">
      <header className="settings-header"><div className="panel-title">{lead}<div><p className="kicker">PREFERENCES</p><h1>Settings</h1></div></div><span className={`connection-status ${online ? 'online' : 'offline'}`} role="status">{online ? <Wifi size={14}/> : <WifiOff size={14}/>}{online ? 'Online · changes sync automatically' : 'Offline · reconnect to sync'}</span></header>

      <section className="settings-card settings-row"><div><h2>Portable backup</h2><p>Download your notes, collections, and tags as JSON.</p></div><button className="settings-button" onClick={exportWorkspace} disabled={busy}><Download size={15}/>Export workspace</button></section>

      <section className="settings-card">
        <div className="legal-tabs" role="group" aria-label="Legal documents"><button className={legal === 'privacy' ? 'active' : ''} aria-pressed={legal === 'privacy'} onClick={() => setLegal('privacy')}><ShieldCheck size={15}/>Privacy policy</button><button className={legal === 'terms' ? 'active' : ''} aria-pressed={legal === 'terms'} onClick={() => setLegal('terms')}><FileText size={15}/>Terms of use</button></div>
        {legal === 'privacy' ? <><p>Your notes are private to your account through Supabase row-level security. Project X does not sell personal data or use workspace content for advertising.</p><p>OAuth providers supply your account identity. You may export or delete your data at any time.</p></> : <><p>Project X is provided as a personal developer workspace. You are responsible for keeping your OAuth account secure and for maintaining backups of critical information.</p><p>Do not use the service to store or share unlawful content. Features may change while the project is under active development.</p></>}
      </section>

      <section className="settings-card settings-row danger-zone"><div><h2>Delete account</h2><p>Permanently removes your account and all of your notes.</p></div><button className="settings-button danger" onClick={() => setConfirming(true)} disabled={busy}><Trash2 size={15}/>Delete my account</button></section>
      {message && <p className="settings-message" role="status">{message}</p>}
    </article>
    {confirming && <ConfirmDialog title="Delete your account?" message="Your Project X account and every note will be permanently deleted. This cannot be undone." confirmLabel="Delete my account" requireText="DELETE" onConfirm={() => void deleteAccount()} onCancel={() => setConfirming(false)}/>}
  </main>
}
