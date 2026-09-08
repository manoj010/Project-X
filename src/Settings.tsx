import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Download, FileText, Settings as SettingsIcon, ShieldCheck, Trash2, Wifi, WifiOff } from 'lucide-react'
import { supabase } from './supabase'
import { downloadJson, getAutoLockMinutes } from './workspaceUtils'

export function Settings({ user, onAccountDeleted }: { user: User; onAccountDeleted: () => Promise<void> }) {
  const [online, setOnline] = useState(navigator.onLine)
  const [autoLock, setAutoLock] = useState(getAutoLockMinutes())
  const [legal, setLegal] = useState<'privacy' | 'terms'>('privacy')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update); window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])

  function saveAutoLock(value: number) {
    setAutoLock(value)
    localStorage.setItem('project-x:auto-lock', String(value))
    window.dispatchEvent(new Event('project-x:auto-lock-change'))
    setMessage('Vault auto-lock preference saved.')
  }

  async function exportWorkspace() {
    if (!supabase || busy) return
    setBusy(true); setMessage('')
    const [notes, snippets, metadata, vaultItems] = await Promise.all([
      supabase.from('notes').select('*').eq('user_id', user.id),
      supabase.from('snippets').select('*').eq('user_id', user.id),
      supabase.from('vault_metadata').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('vault_items').select('*').eq('user_id', user.id),
    ])
    if ([notes, snippets, metadata, vaultItems].some(result => result.error)) setMessage('The workspace export could not be created.')
    else {
      downloadJson(`project-x-backup-${new Date().toISOString().slice(0, 10)}.json`, { format: 'project-x-backup', version: 1, exported_at: new Date().toISOString(), notes: notes.data, snippets: snippets.data, encrypted_vault: { metadata: metadata.data, items: vaultItems.data } })
      setMessage('Workspace backup downloaded. Vault entries remain encrypted.')
    }
    setBusy(false)
  }

  async function deleteAccount() {
    if (!supabase || busy || !window.confirm('Permanently delete your Project X account and every note, snippet, and encrypted vault item? This cannot be undone.')) return
    const phrase = window.prompt('Type DELETE to confirm permanent account deletion.')
    if (phrase !== 'DELETE') return
    setBusy(true); setMessage('')
    const { error } = await supabase.rpc('delete_own_account')
    if (error) { setMessage('Your account could not be deleted. Please try again.'); setBusy(false); return }
    await onAccountDeleted()
  }

  return <>
    <section className="notes-panel settings-list"><header><div><p className="kicker">PREFERENCES</p><h2>Settings</h2></div></header><div className="settings-menu"><button className={legal === 'privacy' ? 'active' : ''} onClick={() => setLegal('privacy')}><ShieldCheck size={17}/>Privacy</button><button className={legal === 'terms' ? 'active' : ''} onClick={() => setLegal('terms')}><FileText size={17}/>Terms</button></div></section>
    <main className="editor-panel settings-panel"><article className="settings-content" key={legal}><span className="settings-heading-icon"><SettingsIcon size={23}/></span><p className="kicker">PROJECT X</p><h1>Workspace settings</h1><div className={`connection-status ${online ? 'online' : 'offline'}`}>{online ? <Wifi size={15}/> : <WifiOff size={15}/>} {online ? 'Online — changes sync automatically' : 'Offline — reconnect before creating or syncing changes'}</div>
      <section><h2>Security</h2><label>Lock Secrets after inactivity<select value={autoLock} onChange={event => saveAutoLock(Number(event.target.value))}>{[1, 5, 10, 15, 30, 60].map(minutes => <option key={minutes} value={minutes}>{minutes} minute{minutes === 1 ? '' : 's'}</option>)}</select></label></section>
      <section><h2>Portable backup</h2><p>Download notes, snippets, collections, tags, and encrypted vault records as JSON. Vault values stay encrypted.</p><button className="settings-action" onClick={exportWorkspace} disabled={busy}><Download size={16}/>Export complete workspace</button></section>
      <section className="legal-copy"><h2>{legal === 'privacy' ? 'Privacy policy' : 'Terms of use'}</h2>{legal === 'privacy' ? <><p>Your notes and snippets are private to your account through Supabase row-level security. Secrets are encrypted in your browser before upload. Project X does not sell personal data or use workspace content for advertising.</p><p>OAuth providers supply your account identity. You may export or delete your data at any time. A forgotten vault master password cannot be recovered.</p></> : <><p>Project X is provided as a personal developer workspace. You are responsible for keeping your OAuth account and vault master password secure and for maintaining backups of critical information.</p><p>Do not use the service to store or share unlawful content. Features may change while the project is under active development.</p></>}</section>
      <section className="danger-zone"><h2>Delete account</h2><p>This permanently removes the account and all owned workspace data.</p><button onClick={deleteAccount} disabled={busy}><Trash2 size={16}/>Delete my account</button></section>
      {message && <p className="settings-message" role="status">{message}</p>}
    </article></main>
  </>
}
