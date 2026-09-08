import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Archive, Check, ChevronDown, Code2, FileText, KeyRound, Layers, LogOut, MoreHorizontal, Plus, Search, Star, Trash2 } from 'lucide-react'
import { supabase } from './supabase'
import { Snippets } from './Snippets'
import { Secrets } from './Secrets'

type Note = {
  id: string
  user_id: string
  title: string
  content: string
  tags: string[]
  is_pinned: boolean
  created_at: string
  updated_at: string
}

type WorkspaceProps = { user: User; onLogout: () => Promise<void>; loggingOut: boolean }
const noteSnapshot = (note: Note) => JSON.stringify([note.title, note.content, note.tags, note.is_pinned])
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))

export function Workspace({ user, onLogout, loggingOut }: WorkspaceProps) {
  const [view, setView] = useState<'notes' | 'snippets' | 'secrets'>('notes')
  const [notes, setNotes] = useState<Note[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [error, setError] = useState('')
  const savedSnapshots = useRef(new Map<string, string>())

  const activeNote = notes.find(note => note.id === activeId) ?? null
  const filteredNotes = useMemo(() => {
    const term = query.trim().toLowerCase()
    const matches = term ? notes.filter(note => `${note.title} ${note.content} ${note.tags.join(' ')}`.toLowerCase().includes(term)) : notes
    return [...matches].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || +new Date(b.updated_at) - +new Date(a.updated_at))
  }, [notes, query])

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        document.querySelector<HTMLInputElement>('[aria-label="Search notes"]')?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  useEffect(() => {
    let active = true
    async function loadNotes() {
      if (!supabase) return
      const { data, error } = await supabase.from('notes').select('*').eq('user_id', user.id).order('updated_at', { ascending: false })
      if (!active) return
      if (error) setError('Could not load your notes. Please refresh and try again.')
      else {
        const loaded = (data ?? []) as Note[]
        loaded.forEach(note => savedSnapshots.current.set(note.id, noteSnapshot(note)))
        setNotes(loaded)
        setActiveId(loaded[0]?.id ?? null)
      }
      setLoading(false)
    }
    void loadNotes()
    return () => { active = false }
  }, [user.id])

  const persistNote = useCallback(async (note: Note) => {
    if (!supabase || savedSnapshots.current.get(note.id) === noteSnapshot(note)) return
    setSaveState('saving')
    const changes = { title: note.title.trim() || 'Untitled note', content: note.content, tags: note.tags, is_pinned: note.is_pinned, updated_at: new Date().toISOString() }
    const { data, error } = await supabase.from('notes').update(changes).eq('id', note.id).eq('user_id', user.id).select().single()
    if (error) { setSaveState('error'); return }
    const saved = data as Note
    savedSnapshots.current.set(saved.id, noteSnapshot(saved))
    setNotes(current => current.map(item => {
      if (item.id !== saved.id) return item
      return noteSnapshot(item) === noteSnapshot(note) ? saved : item
    }))
    setSaveState('saved')
  }, [user.id])

  useEffect(() => {
    if (!activeNote || savedSnapshots.current.get(activeNote.id) === noteSnapshot(activeNote)) return
    setSaveState('saving')
    const timer = window.setTimeout(() => {
      void persistNote(activeNote)
    }, 650)
    return () => window.clearTimeout(timer)
  }, [activeNote, persistNote])

  async function createNote() {
    if (!supabase || creating) return
    setCreating(true); setError('')
    const { data, error } = await supabase.from('notes').insert({ user_id: user.id, title: 'Untitled note' }).select().single()
    if (error) setError('Could not create a note. Please try again.')
    else {
      const note = data as Note
      savedSnapshots.current.set(note.id, noteSnapshot(note))
      setNotes(current => [note, ...current]); setActiveId(note.id); setQuery('')
    }
    setCreating(false)
  }

  function updateActive(changes: Partial<Note>) {
    if (!activeId) return
    setNotes(current => current.map(note => note.id === activeId ? { ...note, ...changes } : note))
  }

  async function deleteActive() {
    if (!supabase || !activeNote || !window.confirm(`Delete “${activeNote.title || 'Untitled note'}”? This cannot be undone.`)) return
    const { error } = await supabase.from('notes').delete().eq('id', activeNote.id).eq('user_id', user.id)
    if (error) { setError('Could not delete the note. Please try again.'); return }
    savedSnapshots.current.delete(activeNote.id)
    const remaining = notes.filter(note => note.id !== activeNote.id)
    setNotes(remaining); setActiveId(remaining[0]?.id ?? null)
  }

  const initials = (user.user_metadata?.full_name || user.email || 'PX').split(/\s|@/).filter(Boolean).slice(0, 2).map((part: string) => part[0].toUpperCase()).join('')

  return <div className="workspace">
    <aside className="app-sidebar">
      <a className="brand compact" href="/"><span className="brand-icon"><Layers size={19}/></span><span>Project<span className="brand-x">X</span></span></a>
      <nav aria-label="Workspace navigation">
        <button className={`nav-item ${view === 'notes' ? 'active' : ''}`} onClick={() => setView('notes')}><FileText size={18}/> Notes <span>{notes.length}</span></button>
        <button className={`nav-item ${view === 'snippets' ? 'active' : ''}`} onClick={() => setView('snippets')}><Code2 size={18}/> Snippets</button>
        <button className={`nav-item ${view === 'secrets' ? 'active' : ''}`} onClick={() => setView('secrets')}><KeyRound size={18}/> Secrets</button>
        <button className="nav-item" disabled><Archive size={18}/> Archive</button>
      </nav>
      <div className="sidebar-spacer"/>
      <div className="user-card"><span className="avatar">{initials}</span><div><strong>{user.user_metadata?.full_name || 'Developer'}</strong><small>{user.email}</small></div><ChevronDown size={15}/></div>
      <button className="signout-link" onClick={onLogout} disabled={loggingOut}><LogOut size={16}/>{loggingOut ? 'Signing out…' : 'Sign out'}</button>
    </aside>

    {view === 'snippets' ? <Snippets user={user}/> : view === 'secrets' ? <Secrets user={user}/> : <>
    <section className="notes-panel">
      <header><div><p className="kicker">COLLECTION</p><h2>Notes</h2></div><button className="new-note" onClick={createNote} disabled={creating}><Plus size={17}/>{creating ? 'Creating…' : 'New note'}</button></header>
      <label className="search-box"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search your notes…" aria-label="Search notes"/><kbd>⌘ K</kbd></label>
      {error && <p className="panel-error" role="alert">{error}</p>}
      <div className="note-list">
        {loading ? <p className="empty-list">Loading notes…</p> : filteredNotes.length === 0 ? <div className="empty-list"><FileText size={26}/><strong>{query ? 'No matching notes' : 'Your notebook is ready'}</strong><p>{query ? 'Try another search.' : 'Create your first note to get started.'}</p></div> : filteredNotes.map(note =>
          <button key={note.id} className={`note-card ${note.id === activeId ? 'selected' : ''}`} onClick={() => setActiveId(note.id)}>
            <div><strong>{note.title || 'Untitled note'}</strong>{note.is_pinned && <Star size={13} fill="currentColor"/>}</div>
            <p>{note.content.trim() || 'Nothing written yet…'}</p>
            <footer><span>{formatDate(note.updated_at)}</span><span>{note.tags.slice(0, 2).map(tag => <i key={tag}>#{tag}</i>)}</span></footer>
          </button>)}
      </div>
    </section>

    <main className="editor-panel">
      {activeNote ? <>
        <header className="editor-toolbar"><span className={`save-status ${saveState}`}><Check size={14}/>{saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Save failed' : 'Saved'}</span><div><button className={`icon-button ${activeNote.is_pinned ? 'pinned' : ''}`} onClick={() => updateActive({ is_pinned: !activeNote.is_pinned })} title="Pin note"><Star size={18} fill={activeNote.is_pinned ? 'currentColor' : 'none'}/></button><button className="icon-button danger" onClick={deleteActive} title="Delete note"><Trash2 size={18}/></button><button className="icon-button" disabled><MoreHorizontal size={18}/></button></div></header>
        <article className="note-editor">
          <input className="title-input" value={activeNote.title} onChange={e => updateActive({ title: e.target.value })} onBlur={() => void persistNote(activeNote)} maxLength={200} placeholder="Untitled note" aria-label="Note title"/>
          <div className="note-meta"><span>Created {formatDate(activeNote.created_at)}</span><span>•</span><span>{activeNote.content.trim() ? activeNote.content.trim().split(/\s+/).length : 0} words</span></div>
          <textarea value={activeNote.content} onChange={e => updateActive({ content: e.target.value })} onBlur={() => void persistNote(activeNote)} placeholder="Start writing…" aria-label="Note content" autoFocus/>
          <label className="tags-editor"><span>Tags</span><input value={activeNote.tags.join(', ')} onChange={e => updateActive({ tags: [...new Set(e.target.value.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 10) })} onBlur={() => void persistNote(activeNote)} placeholder="idea, setup, todo" aria-label="Note tags"/></label>
        </article>
      </> : <div className="editor-empty"><span><FileText size={28}/></span><h2>{loading ? 'Opening your notes…' : 'Choose a note'}</h2><p>{loading ? 'Just a moment.' : 'Select a note from the list or create a new one.'}</p>{!loading && <button className="new-note" onClick={createNote}><Plus size={17}/>Create note</button>}</div>}
    </main>
    </>}
  </div>
}
