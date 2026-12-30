import { useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import type { Note } from './notes'
import { Archive, Check, Download, Eye, FileText, Layers, LogOut, PanelLeftClose, PanelLeftOpen, Plus, Search, Star, WifiOff } from 'lucide-react'
import { ArchiveView } from './ArchiveView'
import { Settings } from './Settings'
import { MarkdownPreview } from './MarkdownPreview'
import { UserMenu } from './UserMenu'
import { ConfirmDialog } from './ConfirmDialog'
import { TagsInput } from './TagsInput'
import { useNotes } from './useNotes'
import { byPinnedThenRecent } from './notes'
import { downloadText } from './workspaceUtils'

type View = 'notes' | 'pinned' | 'archive' | 'settings'
type WorkspaceProps = { user: User; onLogout: () => Promise<void>; loggingOut: boolean; logoutError?: string }
const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))

export function Workspace({ user, onLogout, loggingOut, logoutError }: WorkspaceProps) {
  const [view, setView] = useState<View>('notes')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('project-x:sidebar-collapsed') === 'true')
  const [query, setQuery] = useState('')
  const [collectionFilter, setCollectionFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [dateFilter, setDateFilter] = useState(0)
  const [filterNow] = useState(() => Date.now())
  const [preview, setPreview] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [creating, setCreating] = useState(false)
  const [confirmingLogout, setConfirmingLogout] = useState(false)
  const noteView = view === 'notes' || view === 'pinned'
  const pinnedView = view === 'pinned'
  const { notes, activeId, setActiveId, loading, error, saving, failed, unsaved, conflicts, isUnsaved, update, flush, create, archive, keepMine, takeTheirs } = useNotes(user.id, noteView, online)
  const scopedNotes = useMemo(() => pinnedView ? notes.filter(note => note.is_pinned) : notes, [notes, pinnedView])
  const activeNote = scopedNotes.find(note => note.id === activeId) ?? (pinnedView ? scopedNotes[0] : undefined) ?? null
  const pinnedCount = notes.filter(note => note.is_pinned).length
  const filtering = Boolean(query || collectionFilter || tagFilter || dateFilter)
  const collections = useMemo(() => [...new Set(notes.map(note => note.collection).filter(Boolean))].sort(), [notes])
  const tags = useMemo(() => [...new Set(notes.flatMap(note => note.tags))].sort(), [notes])
  const filteredNotes = useMemo(() => {
    const term = query.trim().toLowerCase()
    const cutoff = dateFilter ? filterNow - dateFilter * 86400000 : 0
    return scopedNotes.filter(note => (!term || `${note.title} ${note.content} ${note.tags.join(' ')} ${note.collection}`.toLowerCase().includes(term)) && (!collectionFilter || note.collection === collectionFilter) && (!tagFilter || note.tags.includes(tagFilter)) && (!cutoff || +new Date(note.updated_at) >= cutoff)).sort(byPinnedThenRecent)
  }, [scopedNotes, query, collectionFilter, tagFilter, dateFilter, filterNow])

  useEffect(() => { localStorage.setItem('project-x:sidebar-collapsed', String(collapsed)) }, [collapsed])

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine)
    const keyboard = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); document.querySelector<HTMLInputElement>('[aria-label="Search notes"]')?.focus() }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'p' && noteView) { event.preventDefault(); setPreview(value => !value) }
    }
    window.addEventListener('online', updateOnline); window.addEventListener('offline', updateOnline); window.addEventListener('keydown', keyboard)
    return () => { window.removeEventListener('online', updateOnline); window.removeEventListener('offline', updateOnline); window.removeEventListener('keydown', keyboard) }
  }, [noteView])

  const save = () => void flush()

  useEffect(() => {
    const saveShortcut = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && noteView) { event.preventDefault(); void flush() } }
    window.addEventListener('keydown', saveShortcut)
    return () => window.removeEventListener('keydown', saveShortcut)
  }, [noteView, flush])

  async function createNote() {
    if (creating || !online) return
    setCreating(true)
    // Clear the filters that would hide the new, empty note.
    if (await create({ title: 'Untitled note', collection: collectionFilter, is_pinned: pinnedView })) { setQuery(''); setTagFilter(''); setDateFilter(0); setPreview(false) }
    setCreating(false)
  }
  function updateActive(changes: Partial<Note>) { if (activeNote) update(activeNote.id, changes) }
  async function requestLogout() { if (await flush()) await onLogout(); else setConfirmingLogout(true) }
  function exportActive() { if (activeNote) downloadText(`${(activeNote.title || 'note').replace(/[^\p{L}\p{N}_-]+/gu, '-')}.md`, `# ${activeNote.title}\n\n${activeNote.content}\n\n${activeNote.tags.map(tag => `#${tag}`).join(' ')}`, 'text/markdown') }
  const conflicted = activeNote !== null && activeNote.id in conflicts
  const remote = activeNote ? conflicts[activeNote.id] : null
  const removedElsewhere = conflicted && (!remote || Boolean(remote.archived_at))
  const unsavedNow = activeNote !== null && isUnsaved(activeNote)
  const status = !online ? (unsavedNow ? 'Offline — unsaved' : 'Offline') : conflicted ? 'Not saved' : unsavedNow ? (failed ? 'Save failed — retrying' : 'Saving…') : saving ? 'Saving…' : 'Saved'
  const statusClass = !online || conflicted || (unsavedNow && failed) ? 'error' : unsavedNow || saving ? 'saving' : 'saved'

  // Sits in the sidebar while expanded, and beside the page heading while collapsed.
  const toggle = <button className="sidebar-toggle" onClick={() => setCollapsed(value => !value)} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}>{collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}</button>
  const headingToggle = collapsed ? toggle : null

  return <div className={`workspace ${collapsed ? 'collapsed' : ''}`}>
    <aside className="app-sidebar"><div className="sidebar-head"><a className="brand compact" href="/"><span className="brand-icon"><Layers size={19}/></span><span>Project<span className="brand-x">X</span></span></a>{!collapsed && toggle}</div><nav aria-label="Workspace navigation"><button className={`nav-item ${view === 'notes' ? 'active' : ''}`} onClick={() => setView('notes')} title="Notes"><FileText size={18}/> Notes <span>{notes.length}</span></button><button className={`nav-item ${view === 'pinned' ? 'active' : ''}`} onClick={() => setView('pinned')} title="Pinned"><Star size={18}/> Pinned <span>{pinnedCount}</span></button><button className={`nav-item ${view === 'archive' ? 'active' : ''}`} onClick={() => setView('archive')} title="Archive"><Archive size={18}/> Archive</button></nav><div className="sidebar-spacer"/>{!online && <div className="offline-badge"><WifiOff size={13}/>Offline</div>}<UserMenu user={user} settingsActive={view === 'settings'} loggingOut={loggingOut} onSettings={() => setView('settings')} onLogout={requestLogout}/></aside>
    {view === 'archive' ? <ArchiveView user={user} lead={headingToggle}/> : view === 'settings' ? <Settings user={user} onAccountDeleted={onLogout} lead={headingToggle}/> : <>
      <section className="notes-panel"><header><div className="panel-title">{headingToggle}<div><p className="kicker">COLLECTION</p><h2>{pinnedView ? 'Pinned' : 'Notes'}</h2></div></div><button className="new-note" onClick={createNote} disabled={creating || !online}><Plus size={17}/>{creating ? 'Creating…' : 'New note'}</button></header><label className="search-box"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search your notes…" aria-label="Search notes"/><kbd>{isMac ? '⌘ K' : 'Ctrl K'}</kbd></label><div className="library-filters"><select value={collectionFilter} onChange={event => setCollectionFilter(event.target.value)} aria-label="Filter notes by collection"><option value="">All collections</option>{collections.map(value => <option key={value}>{value}</option>)}</select><select value={tagFilter} onChange={event => setTagFilter(event.target.value)} aria-label="Filter notes by tag"><option value="">All tags</option>{tags.map(value => <option key={value}>{value}</option>)}</select><select value={dateFilter} onChange={event => setDateFilter(Number(event.target.value))} aria-label="Filter notes by date"><option value="0">Any date</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></div>{error && <p className="panel-error" role="alert">{error}</p>}<div className="note-list">{loading ? <p className="empty-list">Loading notes…</p> : filteredNotes.length === 0 ? <div className="empty-list"><FileText size={26}/><strong>{filtering ? 'No matching notes' : pinnedView ? 'Nothing pinned yet' : 'Your notebook is ready'}</strong><p>{filtering ? 'Try another search or filter.' : pinnedView ? 'Star a note to keep it here.' : 'Create your first note to get started.'}</p></div> : filteredNotes.map(note => <button key={note.id} className={`note-card ${note.id === activeNote?.id ? 'selected' : ''}`} onClick={() => { setActiveId(note.id); setPreview(false) }}><div><strong>{note.title || 'Untitled note'}</strong>{note.is_pinned && <Star size={13} fill="currentColor"/>}</div><p>{note.content.trim() || 'Nothing written yet…'}</p><footer><span>{note.collection || formatDate(note.updated_at)}</span><span>{note.tags.slice(0, 2).map(tag => <i key={tag}>#{tag}</i>)}</span></footer></button>)}</div></section>
      <main className="editor-panel">{activeNote ? <><header className="editor-toolbar"><span className={`save-status ${statusClass}`} role="status">{online ? <Check size={14}/> : <WifiOff size={14}/>} {status}</span><div><button className={`icon-button ${preview ? 'pinned' : ''}`} onClick={() => setPreview(value => !value)} title="Toggle Markdown preview"><Eye size={18}/></button><button className="icon-button" onClick={exportActive} title="Export note"><Download size={18}/></button><button className={`icon-button ${activeNote.is_pinned ? 'pinned' : ''}`} onClick={() => updateActive({ is_pinned: !activeNote.is_pinned })} title="Pin note"><Star size={18} fill={activeNote.is_pinned ? 'currentColor' : 'none'}/></button><button className="icon-button danger" onClick={() => void archive(activeNote.id)} title="Archive note"><Archive size={18}/></button></div></header>{conflicted && <div className="conflict-banner" role="alert"><p>{removedElsewhere ? 'This note was archived or deleted somewhere else.' : 'This note was changed somewhere else.'}</p><button onClick={() => void keepMine(activeNote.id)}>{removedElsewhere ? 'Save mine as a new note' : 'Keep my version'}</button><button onClick={() => takeTheirs(activeNote.id)}>{removedElsewhere ? 'Discard mine' : 'Load the other version'}</button></div>}<article className="note-editor" key={activeNote.id}><input className="title-input" value={activeNote.title} onChange={event => updateActive({ title: event.target.value })} onBlur={save} maxLength={200} placeholder="Untitled note" aria-label="Note title"/><div className="note-meta"><span>Created {formatDate(activeNote.created_at)}</span><span>•</span><span>{activeNote.content.trim() ? activeNote.content.trim().split(/\s+/).length : 0} words</span><span>•</span><span>Markdown {preview ? 'preview' : 'editor'}</span></div>{preview ? <MarkdownPreview value={activeNote.content}/> : <textarea value={activeNote.content} onChange={event => updateActive({ content: event.target.value })} onBlur={save} placeholder={'Start writing…\n\nUse - [ ] for a checklist.'} aria-label="Note content" autoFocus/>}<div className="organization-fields"><label>Collection<input value={activeNote.collection} onChange={event => updateActive({ collection: event.target.value })} onBlur={save} list="note-collections" placeholder="Personal" maxLength={80}/><datalist id="note-collections">{collections.map(value => <option key={value} value={value}/>)}</datalist></label><label>Tags<TagsInput tags={activeNote.tags} onChange={value => updateActive({ tags: value })} onBlur={save}/></label></div></article></> : <div className="editor-empty"><span><FileText size={28}/></span><h2>{loading ? 'Opening your notes…' : 'Choose a note'}</h2><p>{loading ? 'Just a moment.' : 'Select a note from the list or create a new one.'}</p>{!loading && <button className="new-note" onClick={createNote}><Plus size={17}/>Create note</button>}</div>}</main>
    </>}
    {logoutError && <p className="toast" role="alert">{logoutError}</p>}
    {confirmingLogout && <ConfirmDialog title="Sign out with unsaved changes?" message={unsaved ? 'Some changes have not been saved. Signing out will discard them.' : 'Your changes are now saved. You can sign out safely.'} confirmLabel="Sign out" icon={<LogOut size={20}/>} onConfirm={() => { setConfirmingLogout(false); void onLogout() }} onCancel={() => setConfirmingLogout(false)}/>}
  </div>
}
