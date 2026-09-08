import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { Check, Clipboard, ClipboardCheck, Download, Eye, EyeOff, KeyRound, Lock, Plus, RefreshCw, Search, ShieldCheck, Sparkles, Star, Trash2 } from 'lucide-react'
import { supabase } from './supabase'
import { createSalt, decryptValue, deriveVaultKey, encryptValue } from './vaultCrypto'
import { downloadJson, generatePassword, getAutoLockMinutes, passwordStrength } from './workspaceUtils'

type VaultMetadata = { user_id: string; salt: string; verifier_ciphertext: string; verifier_iv: string; kdf_iterations: number; version: number }
type VaultRow = { id: string; user_id: string; ciphertext: string; iv: string; version: number; created_at: string; updated_at: string }
type SecretPayload = { title: string; username: string; secret: string; url: string; notes: string; tags: string[]; is_favorite: boolean }
type VaultItem = VaultRow & SecretPayload

const KDF_ITERATIONS = 600_000
const VERIFIER = 'project-x-vault-check:v1'
const EMPTY_SECRET: SecretPayload = { title: 'Untitled secret', username: '', secret: '', url: '', notes: '', tags: [], is_favorite: false }
const payloadSnapshot = (item: VaultItem) => JSON.stringify([item.title, item.username, item.secret, item.url, item.notes, item.tags, item.is_favorite])
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))

export function Secrets({ user }: { user: User }) {
  const [metadata, setMetadata] = useState<VaultMetadata | null>(null)
  const [checking, setChecking] = useState(true)
  const [unlocked, setUnlocked] = useState(false)
  const [items, setItems] = useState<VaultItem[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [revealed, setRevealed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [autoLockMinutes, setAutoLockMinutes] = useState(getAutoLockMinutes())
  const keyRef = useRef<CryptoKey | null>(null)
  const savedSnapshots = useRef(new Map<string, string>())

  const activeItem = items.find(item => item.id === activeId) ?? null
  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase()
    const matches = term ? items.filter(item => `${item.title} ${item.username} ${item.url} ${item.notes} ${item.tags.join(' ')}`.toLowerCase().includes(term)) : items
    return [...matches].sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite) || +new Date(b.updated_at) - +new Date(a.updated_at))
  }, [items, query])

  const lockVault = useCallback(() => {
    keyRef.current = null
    savedSnapshots.current.clear()
    setItems([]); setActiveId(null); setUnlocked(false); setPassword(''); setConfirmation(''); setRevealed(false); setCopied(false); setError('')
  }, [])

  useEffect(() => {
    let active = true
    async function loadMetadata() {
      if (!supabase) return
      const { data, error } = await supabase.from('vault_metadata').select('*').eq('user_id', user.id).maybeSingle()
      if (!active) return
      if (error) setError('Could not check your vault. Please refresh and try again.')
      else setMetadata(data as VaultMetadata | null)
      setChecking(false)
    }
    void loadMetadata()
    return () => { active = false; keyRef.current = null }
  }, [user.id])

  useEffect(() => {
    if (!unlocked) return
    const syncPreference = () => setAutoLockMinutes(getAutoLockMinutes())
    window.addEventListener('project-x:auto-lock-change', syncPreference)
    let timer = window.setTimeout(lockVault, autoLockMinutes * 60 * 1000)
    const resetTimer = () => { window.clearTimeout(timer); timer = window.setTimeout(lockVault, autoLockMinutes * 60 * 1000) }
    for (const event of ['keydown', 'pointerdown'] as const) window.addEventListener(event, resetTimer)
    return () => { window.clearTimeout(timer); window.removeEventListener('project-x:auto-lock-change', syncPreference); for (const event of ['keydown', 'pointerdown'] as const) window.removeEventListener(event, resetTimer) }
  }, [unlocked, lockVault, autoLockMinutes])

  async function loadItems(key: CryptoKey) {
    if (!supabase) return
    const { data, error } = await supabase.from('vault_items').select('*').eq('user_id', user.id).order('updated_at', { ascending: false })
    if (error) throw error
    const decrypted = await Promise.all(((data ?? []) as VaultRow[]).map(async row => {
      const value = await decryptValue(key, { ciphertext: row.ciphertext, iv: row.iv }, `${user.id}:${row.id}`)
      return { ...row, ...(JSON.parse(value) as SecretPayload) }
    }))
    decrypted.forEach(item => savedSnapshots.current.set(item.id, payloadSnapshot(item)))
    setItems(decrypted); setActiveId(decrypted[0]?.id ?? null)
  }

  async function setupVault(event: FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    if (password.length < 12) { setError('Use at least 12 characters for your master password.'); return }
    if (password !== confirmation) { setError('The master passwords do not match.'); return }
    setBusy(true); setError('')
    try {
      const salt = createSalt()
      const key = await deriveVaultKey(password, salt, KDF_ITERATIONS)
      const verifier = await encryptValue(key, VERIFIER, `${user.id}:vault-check`)
      const record = { user_id: user.id, salt, verifier_ciphertext: verifier.ciphertext, verifier_iv: verifier.iv, kdf_iterations: KDF_ITERATIONS, version: 1 }
      const { data, error } = await supabase.from('vault_metadata').insert(record).select().single()
      if (error) throw error
      keyRef.current = key; setMetadata(data as VaultMetadata); setUnlocked(true); setPassword(''); setConfirmation('')
      await loadItems(key)
    } catch { setError('Could not create your vault. Please try again.') }
    finally { setBusy(false) }
  }

  async function unlockVault(event: FormEvent) {
    event.preventDefault()
    if (!metadata || busy) return
    setBusy(true); setError('')
    try {
      const key = await deriveVaultKey(password, metadata.salt, metadata.kdf_iterations)
      const verifier = await decryptValue(key, { ciphertext: metadata.verifier_ciphertext, iv: metadata.verifier_iv }, `${user.id}:vault-check`)
      if (verifier !== VERIFIER) throw new Error('Invalid verifier')
      keyRef.current = key; setUnlocked(true); setPassword('')
      await loadItems(key)
    } catch { keyRef.current = null; setError('That master password could not unlock this vault.') }
    finally { setBusy(false) }
  }

  const persistItem = useCallback(async (item: VaultItem) => {
    const key = keyRef.current
    if (!supabase || !key || savedSnapshots.current.get(item.id) === payloadSnapshot(item)) return
    setSaveState('saving')
    try {
      const payload: SecretPayload = { title: item.title.trim() || 'Untitled secret', username: item.username, secret: item.secret, url: item.url, notes: item.notes, tags: item.tags, is_favorite: item.is_favorite }
      const encrypted = await encryptValue(key, JSON.stringify(payload), `${user.id}:${item.id}`)
      const updatedAt = new Date().toISOString()
      const { data, error } = await supabase.from('vault_items').update({ ...encrypted, updated_at: updatedAt }).eq('id', item.id).eq('user_id', user.id).select().single()
      if (error) throw error
      const row = data as VaultRow
      const saved = { ...row, ...payload }
      savedSnapshots.current.set(saved.id, payloadSnapshot(saved))
      setItems(current => current.map(currentItem => currentItem.id === saved.id && payloadSnapshot(currentItem) === payloadSnapshot(item) ? saved : currentItem))
      setSaveState('saved')
    } catch { setSaveState('error') }
  }, [user.id])

  useEffect(() => {
    if (!activeItem || savedSnapshots.current.get(activeItem.id) === payloadSnapshot(activeItem)) return
    setSaveState('saving')
    const timer = window.setTimeout(() => void persistItem(activeItem), 650)
    return () => window.clearTimeout(timer)
  }, [activeItem, persistItem])

  async function createItem() {
    const key = keyRef.current
    if (!supabase || !key || busy) return
    setBusy(true); setError('')
    try {
      const id = crypto.randomUUID()
      const encrypted = await encryptValue(key, JSON.stringify(EMPTY_SECRET), `${user.id}:${id}`)
      const { data, error } = await supabase.from('vault_items').insert({ id, user_id: user.id, ...encrypted, version: 1 }).select().single()
      if (error) throw error
      const item = { ...(data as VaultRow), ...EMPTY_SECRET }
      savedSnapshots.current.set(item.id, payloadSnapshot(item))
      setItems(current => [item, ...current]); setActiveId(item.id); setQuery(''); setRevealed(false)
    } catch { setError('Could not create a secret. Please try again.') }
    finally { setBusy(false) }
  }

  function updateActive(changes: Partial<SecretPayload>) {
    if (!activeId) return
    setCopied(false)
    setItems(current => current.map(item => item.id === activeId ? { ...item, ...changes } : item))
  }

  async function copySecret() {
    if (!activeItem) return
    try { await navigator.clipboard.writeText(activeItem.secret); setCopied(true); window.setTimeout(() => setCopied(false), 1600) }
    catch { setError('Could not copy this value.') }
  }

  function exportEncryptedVault() {
    if (!metadata) return
    downloadJson(`project-x-encrypted-vault-${new Date().toISOString().slice(0, 10)}.json`, {
      format: 'project-x-encrypted-vault', version: 1, exported_at: new Date().toISOString(), metadata,
      items: items.map(({ id, user_id, ciphertext, iv, version, created_at, updated_at }) => ({ id, user_id, ciphertext, iv, version, created_at, updated_at })),
    })
  }

  async function changeMasterPassword() {
    if (!supabase || !metadata || !keyRef.current || busy) return
    const currentPassword = window.prompt('Enter your current master password.')
    if (!currentPassword) return
    const nextPassword = window.prompt('Enter a new master password with at least 12 characters.')
    if (!nextPassword || nextPassword.length < 12) { setError('The new master password must have at least 12 characters.'); return }
    const confirmation = window.prompt('Enter the new master password again.')
    if (nextPassword !== confirmation) { setError('The new master passwords do not match.'); return }
    setBusy(true); setError('')
    try {
      const currentKey = await deriveVaultKey(currentPassword, metadata.salt, metadata.kdf_iterations)
      if (await decryptValue(currentKey, { ciphertext: metadata.verifier_ciphertext, iv: metadata.verifier_iv }, `${user.id}:vault-check`) !== VERIFIER) throw new Error('Incorrect password')
      const salt = createSalt(); const nextKey = await deriveVaultKey(nextPassword, salt, KDF_ITERATIONS)
      const verifier = await encryptValue(nextKey, VERIFIER, `${user.id}:vault-check`)
      const encryptedItems = await Promise.all(items.map(async item => ({ id: item.id, ...(await encryptValue(nextKey, JSON.stringify({ title: item.title, username: item.username, secret: item.secret, url: item.url, notes: item.notes, tags: item.tags, is_favorite: item.is_favorite }), `${user.id}:${item.id}`)) })))
      const { error } = await supabase.rpc('rotate_vault_key', { new_metadata: { salt, verifier_ciphertext: verifier.ciphertext, verifier_iv: verifier.iv, kdf_iterations: KDF_ITERATIONS }, new_items: encryptedItems })
      if (error) throw error
      keyRef.current = nextKey; setMetadata({ ...metadata, salt, verifier_ciphertext: verifier.ciphertext, verifier_iv: verifier.iv, kdf_iterations: KDF_ITERATIONS }); setError('Master password changed successfully.')
    } catch { setError('The master password could not be changed. Check your current password and try again.') }
    finally { setBusy(false) }
  }

  async function deleteActive() {
    if (!supabase || !activeItem || !window.confirm(`Delete “${activeItem.title || 'Untitled secret'}”? This cannot be undone.`)) return
    const { error } = await supabase.from('vault_items').delete().eq('id', activeItem.id).eq('user_id', user.id)
    if (error) { setError('Could not delete this secret.'); return }
    savedSnapshots.current.delete(activeItem.id)
    const remaining = items.filter(item => item.id !== activeItem.id)
    setItems(remaining); setActiveId(remaining[0]?.id ?? null); setRevealed(false)
  }

  if (checking) return <><section className="notes-panel vault-list"><div className="vault-side-empty"><ShieldCheck size={28}/><h2>Encrypted Vault</h2><p>Checking your vault…</p></div></section><main className="editor-panel"><div className="editor-empty"><Lock size={28}/><h2>Securing your space…</h2></div></main></>

  if (!unlocked) return <><section className="notes-panel vault-list"><div className="vault-side-empty"><ShieldCheck size={28}/><h2>Encrypted Vault</h2><p>Your private fields are encrypted in this browser before they are saved.</p><ul><li>AES-256-GCM encryption</li><li>Master password stays on this device</li><li>Automatically locks after {autoLockMinutes} minutes</li></ul></div></section><main className="editor-panel vault-gate"><form onSubmit={metadata ? unlockVault : setupVault}><span className="vault-icon"><Lock size={24}/></span><p className="kicker">{metadata ? 'VAULT LOCKED' : 'FIRST-TIME SETUP'}</p><h2>{metadata ? 'Unlock your secrets.' : 'Create a master password.'}</h2><p>{metadata ? 'Enter your master password to decrypt your vault in this browser.' : 'Use a unique password you can remember. It cannot be recovered or reset.'}</p><label>Master password<input type="password" value={password} onChange={event => setPassword(event.target.value)} minLength={12} autoComplete={metadata ? 'current-password' : 'new-password'} autoFocus/></label>{!metadata && <><div className={`password-strength strength-${passwordStrength(password).score}`}><span/><small>{passwordStrength(password).label}</small></div><button className="secondary-action" type="button" onClick={() => setPassword(generatePassword())}><Sparkles size={14}/>Generate strong password</button><label>Confirm master password<input type="password" value={confirmation} onChange={event => setConfirmation(event.target.value)} minLength={12} autoComplete="new-password"/></label></>}{error && <p className="panel-error" role="alert">{error}</p>}<button className="new-note" type="submit" disabled={busy}>{busy ? 'Working…' : metadata ? 'Unlock vault' : 'Create encrypted vault'}</button></form></main></>

  return <>
    <section className="notes-panel vault-list"><header><div><p className="kicker">ENCRYPTED</p><h2>Secrets</h2></div><button className="new-note" onClick={createItem} disabled={busy}><Plus size={17}/>New secret</button></header><label className="search-box"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search unlocked vault…" aria-label="Search secrets"/><kbd>⌘ K</kbd></label>{error && <p className="panel-error" role="alert">{error}</p>}<div className="note-list">{filteredItems.length === 0 ? <div className="empty-list"><KeyRound size={26}/><strong>{query ? 'No matching secrets' : 'Your vault is empty'}</strong><p>{query ? 'Try another search.' : 'Add your first encrypted item.'}</p></div> : filteredItems.map(item => <button key={item.id} className={`note-card vault-card ${item.id === activeId ? 'selected' : ''}`} onClick={() => { setActiveId(item.id); setRevealed(false); setCopied(false) }}><div><strong>{item.title || 'Untitled secret'}</strong>{item.is_favorite && <Star size={13} fill="currentColor"/>}</div><p>{item.username || item.url || 'Encrypted entry'}</p><footer><span>{formatDate(item.updated_at)}</span><span><Lock size={10}/> encrypted</span></footer></button>)}</div><div className="vault-actions"><button onClick={exportEncryptedVault}><Download size={14}/>Encrypted backup</button><button onClick={() => void changeMasterPassword()} disabled={busy}><RefreshCw size={14}/>Change password</button></div><button className="lock-vault" onClick={lockVault}><Lock size={14}/>Lock vault</button></section>
    <main className="editor-panel vault-editor-panel">{activeItem ? <><header className="editor-toolbar"><span className={`save-status ${saveState}`}><Check size={14}/>{saveState === 'saving' ? 'Encrypting…' : saveState === 'error' ? 'Save failed' : 'Encrypted & saved'}</span><div><button className="icon-button" onClick={() => { updateActive({ secret: generatePassword() }); setRevealed(true) }} title="Generate strong secret"><Sparkles size={18}/></button><button className={`icon-button ${activeItem.is_favorite ? 'pinned' : ''}`} onClick={() => updateActive({ is_favorite: !activeItem.is_favorite })} title="Favorite secret"><Star size={18} fill={activeItem.is_favorite ? 'currentColor' : 'none'}/></button><button className="icon-button danger" onClick={deleteActive} title="Delete secret"><Trash2 size={18}/></button></div></header><article className="note-editor vault-editor"><input className="title-input" value={activeItem.title} onChange={event => updateActive({ title: event.target.value })} onBlur={() => void persistItem(activeItem)} maxLength={200} placeholder="Untitled secret" aria-label="Secret title"/><div className="note-meta"><span>Created {formatDate(activeItem.created_at)}</span><span>•</span><span>Encrypted locally</span><span>•</span><span>{passwordStrength(activeItem.secret).label}</span></div><div className="vault-fields"><label>Username or email<input value={activeItem.username} onChange={event => updateActive({ username: event.target.value })} onBlur={() => void persistItem(activeItem)} autoComplete="off"/></label><label>Secret value<div className="secret-value"><input type={revealed ? 'text' : 'password'} value={activeItem.secret} onChange={event => updateActive({ secret: event.target.value })} onBlur={() => void persistItem(activeItem)} autoComplete="off"/><button type="button" onClick={() => setRevealed(value => !value)} title={revealed ? 'Hide secret' : 'Reveal secret'}>{revealed ? <EyeOff size={16}/> : <Eye size={16}/>}</button><button type="button" onClick={copySecret} title="Copy secret">{copied ? <ClipboardCheck size={16}/> : <Clipboard size={16}/>}</button></div></label><label>Website<input type="url" value={activeItem.url} onChange={event => updateActive({ url: event.target.value })} onBlur={() => void persistItem(activeItem)} placeholder="https://"/></label><label>Notes<textarea value={activeItem.notes} onChange={event => updateActive({ notes: event.target.value })} onBlur={() => void persistItem(activeItem)} placeholder="Recovery details, setup notes…"/></label></div><label className="tags-editor"><span>Tags</span><input value={activeItem.tags.join(', ')} onChange={event => updateActive({ tags: [...new Set(event.target.value.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 10) })} onBlur={() => void persistItem(activeItem)} placeholder="work, api, personal"/></label></article></> : <div className="editor-empty"><KeyRound size={28}/><h2>Choose a secret</h2><p>Select an encrypted entry or add a new one.</p><button className="new-note" onClick={createItem}><Plus size={17}/>Add secret</button></div>}</main>
  </>
}
