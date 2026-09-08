import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Archive, Check, ChevronDown, Code2, Download, Eye, FileText, KeyRound, Layers, LogOut, Plus, Search, Settings as SettingsIcon, Star, WifiOff } from 'lucide-react'
import { supabase } from './supabase'
import { Snippets } from './Snippets'
import { Secrets } from './Secrets'
import { ArchiveView } from './ArchiveView'
import { Settings } from './Settings'
import { MarkdownPreview } from './MarkdownPreview'
import { downloadText } from './workspaceUtils'

type Note = { id: string; user_id: string; title: string; content: string; tags: string[]; collection: string; is_pinned: boolean; created_at: string; updated_at: string; archived_at: string | null }
type View = 'notes' | 'snippets' | 'secrets' | 'archive' | 'settings'
type WorkspaceProps = { user: User; onLogout: () => Promise<void>; loggingOut: boolean }
const noteSnapshot = (note: Note) => JSON.stringify([note.title, note.content, note.tags, note.collection, note.is_pinned])
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))

export function Workspace({ user, onLogout, loggingOut }: WorkspaceProps) {
  const [view, setView] = useState<View>('notes')
  const [notes, setNotes] = useState<Note[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [collectionFilter, setCollectionFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [dateFilter, setDateFilter] = useState(0)
  const [pinnedOnly, setPinnedOnly] = useState(false)
  const [filterNow] = useState(() => Date.now())
  const [preview, setPreview] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [error, setError] = useState('')
  const savedSnapshots = useRef(new Map<string, string>())
  const activeNote = notes.find(note => note.id === activeId) ?? null
  const collections = useMemo(() => [...new Set(notes.map(note => note.collection).filter(Boolean))].sort(), [notes])
  const tags = useMemo(() => [...new Set(notes.flatMap(note => note.tags))].sort(), [notes])
  const filteredNotes = useMemo(() => {
    const term = query.trim().toLowerCase()
    const cutoff = dateFilter ? filterNow - dateFilter * 86400000 : 0
    return notes.filter(note => (!term || `${note.title} ${note.content} ${note.tags.join(' ')} ${note.collection}`.toLowerCase().includes(term)) && (!collectionFilter || note.collection === collectionFilter) && (!tagFilter || note.tags.includes(tagFilter)) && (!pinnedOnly || note.is_pinned) && (!cutoff || +new Date(note.updated_at) >= cutoff)).sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || +new Date(b.updated_at) - +new Date(a.updated_at))
  }, [notes, query, collectionFilter, tagFilter, dateFilter, pinnedOnly, filterNow])

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine)
    const keyboard = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); document.querySelector<HTMLInputElement>('[aria-label="Search notes"]')?.focus() }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'p' && view === 'notes') { event.preventDefault(); setPreview(value => !value) }
    }
    window.addEventListener('online', updateOnline); window.addEventListener('offline', updateOnline); window.addEventListener('keydown', keyboard)
    return () => { window.removeEventListener('online', updateOnline); window.removeEventListener('offline', updateOnline); window.removeEventListener('keydown', keyboard) }
  }, [view])

  useEffect(() => {
    let active = true
    async function loadNotes() {
      if (!supabase || view !== 'notes') return
      setLoading(true)
      const { data, error } = await supabase.from('notes').select('*').eq('user_id', user.id).is('archived_at', null).order('updated_at', { ascending: false })
      if (!active) return
      if (error) setError('Could not load your notes. Please refresh and try again.')
      else { const loaded = (data ?? []) as Note[]; loaded.forEach(note => savedSnapshots.current.set(note.id, noteSnapshot(note))); setNotes(loaded); setActiveId(loaded[0]?.id ?? null) }
      setLoading(false)
    }
    void loadNotes(); return () => { active = false }
  }, [user.id, view])

  const persistNote = useCallback(async (note: Note) => {
    if (!supabase || !online || savedSnapshots.current.get(note.id) === noteSnapshot(note)) return
    setSaveState('saving')
    const changes = { title: note.title.trim() || 'Untitled note', content: note.content, tags: note.tags, collection: note.collection.trim(), is_pinned: note.is_pinned, updated_at: new Date().toISOString() }
    const { data, error } = await supabase.from('notes').update(changes).eq('id', note.id).eq('user_id', user.id).select().single()
    if (error) { setSaveState('error'); return }
    const saved = data as Note; savedSnapshots.current.set(saved.id, noteSnapshot(saved)); setNotes(current => current.map(item => item.id === saved.id && noteSnapshot(item) === noteSnapshot(note) ? saved : item)); setSaveState('saved')
  }, [user.id, online])

  useEffect(() => {
    if (!activeNote || savedSnapshots.current.get(activeNote.id) === noteSnapshot(activeNote)) return
    setSaveState(online ? 'saving' : 'error'); if (!online) return
    const timer = window.setTimeout(() => void persistNote(activeNote), 650)
    return () => window.clearTimeout(timer)
  }, [activeNote, persistNote, online])

  useEffect(() => {
    const saveShortcut = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && activeNote) { event.preventDefault(); void persistNote(activeNote) } }
    window.addEventListener('keydown', saveShortcut)
    return () => window.removeEventListener('keydown', saveShortcut)
  }, [activeNote, persistNote])

  async function createNote() {
    if (!supabase || creating || !online) return
    setCreating(true); setError('')
    const { data, error } = await supabase.from('notes').insert({ user_id: user.id, title: 'Untitled note', collection: collectionFilter }).select().single()
    if (error) setError('Could not create a note. Please try again.')
    else { const note = data as Note; savedSnapshots.current.set(note.id, noteSnapshot(note)); setNotes(current => [note, ...current]); setActiveId(note.id); setQuery(''); setPreview(false) }
    setCreating(false)
  }
  function updateActive(changes: Partial<Note>) { if (activeId) setNotes(current => current.map(note => note.id === activeId ? { ...note, ...changes } : note)) }
  async function archiveActive() {
    if (!supabase || !activeNote || !online) return
    const { error } = await supabase.from('notes').update({ archived_at: new Date().toISOString() }).eq('id', activeNote.id).eq('user_id', user.id)
    if (error) { setError('Could not archive the note. Please try again.'); return }
    savedSnapshots.current.delete(activeNote.id); const remaining = notes.filter(note => note.id !== activeNote.id); setNotes(remaining); setActiveId(remaining[0]?.id ?? null)
  }
  function exportActive() { if (activeNote) downloadText(`${(activeNote.title || 'note').replace(/[^a-z0-9-_]+/gi, '-')}.md`, `# ${activeNote.title}\n\n${activeNote.content}\n\n${activeNote.tags.map(tag => `#${tag}`).join(' ')}`, 'text/markdown') }
  const initials = (user.user_metadata?.full_name || user.email || 'PX').split(/\s|@/).filter(Boolean).slice(0, 2).map((part: string) => part[0].toUpperCase()).join('')

  return <div className="workspace">
    <aside className="app-sidebar"><a className="brand compact" href="/"><span className="brand-icon"><Layers size={19}/></span><span>Project<span className="brand-x">X</span></span></a><nav aria-label="Workspace navigation"><button className={`nav-item ${view === 'notes' ? 'active' : ''}`} onClick={() => setView('notes')}><FileText size={18}/> Notes <span>{notes.length}</span></button><button className={`nav-item ${view === 'snippets' ? 'active' : ''}`} onClick={() => setView('snippets')}><Code2 size={18}/> Snippets</button><button className={`nav-item ${view === 'secrets' ? 'active' : ''}`} onClick={() => setView('secrets')}><KeyRound size={18}/> Secrets</button><button className={`nav-item ${view === 'archive' ? 'active' : ''}`} onClick={() => setView('archive')}><Archive size={18}/> Archive</button><button className={`nav-item ${view === 'settings' ? 'active' : ''}`} onClick={() => setView('settings')}><SettingsIcon size={18}/> Settings</button></nav><div className="sidebar-spacer"/>{!online && <div className="offline-badge"><WifiOff size={13}/>Offline</div>}<div className="user-card"><span className="avatar">{initials}</span><div><strong>{user.user_metadata?.full_name || 'Developer'}</strong><small>{user.email}</small></div><ChevronDown size={15}/></div><button className="signout-link" onClick={onLogout} disabled={loggingOut}><LogOut size={16}/>{loggingOut ? 'Signing out…' : 'Sign out'}</button></aside>
    {view === 'snippets' ? <Snippets user={user}/> : view === 'secrets' ? <Secrets user={user}/> : view === 'archive' ? <ArchiveView user={user}/> : view === 'settings' ? <Settings user={user} onAccountDeleted={onLogout}/> : <>
      <section className="notes-panel"><header><div><p className="kicker">COLLECTION</p><h2>Notes</h2></div><button className="new-note" onClick={createNote} disabled={creating || !online}><Plus size={17}/>{creating ? 'Creating…' : 'New note'}</button></header><label className="search-box"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search your notes…" aria-label="Search notes"/><kbd>⌘ K</kbd></label><div className="library-filters"><select value={collectionFilter} onChange={event => setCollectionFilter(event.target.value)} aria-label="Filter notes by collection"><option value="">All collections</option>{collections.map(value => <option key={value}>{value}</option>)}</select><select value={tagFilter} onChange={event => setTagFilter(event.target.value)} aria-label="Filter notes by tag"><option value="">All tags</option>{tags.map(value => <option key={value}>{value}</option>)}</select><select value={dateFilter} onChange={event => setDateFilter(Number(event.target.value))} aria-label="Filter notes by date"><option value="0">Any date</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select><label className="toggle-filter"><input type="checkbox" checked={pinnedOnly} onChange={event => setPinnedOnly(event.target.checked)}/>Pinned only</label></div>{error && <p className="panel-error" role="alert">{error}</p>}<div className="note-list">{loading ? <p className="empty-list">Loading notes…</p> : filteredNotes.length === 0 ? <div className="empty-list"><FileText size={26}/><strong>{query || collectionFilter || tagFilter || dateFilter || pinnedOnly ? 'No matching notes' : 'Your notebook is ready'}</strong><p>{query || collectionFilter || tagFilter || dateFilter || pinnedOnly ? 'Try another search or filter.' : 'Create your first note to get started.'}</p></div> : filteredNotes.map(note => <button key={note.id} className={`note-card ${note.id === activeId ? 'selected' : ''}`} onClick={() => { setActiveId(note.id); setPreview(false) }}><div><strong>{note.title || 'Untitled note'}</strong>{note.is_pinned && <Star size={13} fill="currentColor"/>}</div><p>{note.content.trim() || 'Nothing written yet…'}</p><footer><span>{note.collection || formatDate(note.updated_at)}</span><span>{note.tags.slice(0, 2).map(tag => <i key={tag}>#{tag}</i>)}</span></footer></button>)}</div></section>
      <main className="editor-panel">{activeNote ? <><header className="editor-toolbar"><span className={`save-status ${saveState}`}>{online ? <Check size={14}/> : <WifiOff size={14}/>} {!online ? 'Offline — unsaved' : saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Save failed' : 'Saved'}</span><div><button className={`icon-button ${preview ? 'pinned' : ''}`} onClick={() => setPreview(value => !value)} title="Toggle Markdown preview"><Eye size={18}/></button><button className="icon-button" onClick={exportActive} title="Export note"><Download size={18}/></button><button className={`icon-button ${activeNote.is_pinned ? 'pinned' : ''}`} onClick={() => updateActive({ is_pinned: !activeNote.is_pinned })} title="Pin note"><Star size={18} fill={activeNote.is_pinned ? 'currentColor' : 'none'}/></button><button className="icon-button danger" onClick={archiveActive} title="Archive note"><Archive size={18}/></button></div></header><article className="note-editor"><input className="title-input" value={activeNote.title} onChange={event => updateActive({ title: event.target.value })} onBlur={() => void persistNote(activeNote)} maxLength={200} placeholder="Untitled note" aria-label="Note title"/><div className="note-meta"><span>Created {formatDate(activeNote.created_at)}</span><span>•</span><span>{activeNote.content.trim() ? activeNote.content.trim().split(/\s+/).length : 0} words</span><span>•</span><span>Markdown {preview ? 'preview' : 'editor'}</span></div>{preview ? <MarkdownPreview value={activeNote.content}/> : <textarea value={activeNote.content} onChange={event => updateActive({ content: event.target.value })} onBlur={() => void persistNote(activeNote)} placeholder={'Start writing…\n\nUse - [ ] for a checklist.'} aria-label="Note content" autoFocus/>}<div className="organization-fields"><label>Collection<input value={activeNote.collection} onChange={event => updateActive({ collection: event.target.value })} onBlur={() => void persistNote(activeNote)} list="note-collections" placeholder="Personal" maxLength={80}/><datalist id="note-collections">{collections.map(value => <option key={value} value={value}/>)}</datalist></label><label>Tags<input value={activeNote.tags.join(', ')} onChange={event => updateActive({ tags: [...new Set(event.target.value.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 10) })} onBlur={() => void persistNote(activeNote)} placeholder="idea, setup, todo"/></label></div></article></> : <div className="editor-empty"><span><FileText size={28}/></span><h2>{loading ? 'Opening your notes…' : 'Choose a note'}</h2><p>{loading ? 'Just a moment.' : 'Select a note from the list or create a new one.'}</p>{!loading && <button className="new-note" onClick={createNote}><Plus size={17}/>Create note</button>}</div>}</main>
    </>}
  </div>
}
