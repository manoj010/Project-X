import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { Archive, FileText, RotateCcw, Search, Trash2 } from 'lucide-react'
import { supabase } from './supabase'
import { ConfirmDialog } from './ConfirmDialog'
import { fetchAll } from './notes'
import type { Note } from './notes'

type ArchivedItem = { id: string; title: string; body: string; tags: string[]; archived_at: string }
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value))

export function ArchiveView({ user, lead }: { user: User; lead?: ReactNode }) {
  const [items, setItems] = useState<ArchivedItem[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase()
    return items.filter(item => !term || `${item.title} ${item.body} ${item.tags.join(' ')}`.toLowerCase().includes(term))
  }, [items, query])
  // Never act on a note the search has hidden.
  const activeItem = filteredItems.find(item => item.id === activeId) ?? filteredItems[0] ?? null

  useEffect(() => {
    let active = true
    async function loadArchive() {
      const client = supabase
      if (!client) return
      try {
        const data = await fetchAll<Note>((from, to) => client.from('notes').select('*').eq('user_id', user.id).not('archived_at', 'is', null).order('archived_at', { ascending: false }).order('id').range(from, to))
        if (!active) return
        const loaded: ArchivedItem[] = data.map(note => ({ id: note.id, title: note.title, body: note.content, tags: note.tags, archived_at: note.archived_at as string }))
        setItems(loaded)
        setActiveId(loaded[0]?.id ?? null)
      } catch {
        if (active) setError('Could not load your archive. Please refresh and try again.')
      }
      if (active) setLoading(false)
    }
    void loadArchive()
    return () => { active = false }
  }, [user.id])

  function removeActive(item: ArchivedItem) {
    const remaining = items.filter(current => current.id !== item.id)
    setItems(remaining)
    setActiveId(remaining[0]?.id ?? null)
  }

  async function restoreActive() {
    if (!supabase || !activeItem || working) return
    setWorking(true); setError('')
    const { error } = await supabase.from('notes').update({ archived_at: null, updated_at: new Date().toISOString() }).eq('id', activeItem.id).eq('user_id', user.id)
    if (error) setError('Could not restore this note. Please try again.')
    else removeActive(activeItem)
    setWorking(false)
  }

  async function permanentlyDeleteActive() {
    if (!supabase || !activeItem || working) return
    setConfirming(false)
    setWorking(true); setError('')
    const { error } = await supabase.from('notes').delete().eq('id', activeItem.id).eq('user_id', user.id)
    if (error) setError('Could not permanently delete this note. Please try again.')
    else removeActive(activeItem)
    setWorking(false)
  }

  return <>
    <section className="notes-panel archive-panel">
      <header><div className="panel-title">{lead}<div><p className="kicker">RECOVER</p><h2>Archive</h2></div></div></header>
      <label className="search-box"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search archive…" aria-label="Search archive"/></label>
      {error && <p className="panel-error" role="alert">{error}</p>}
      <div className="note-list">{loading ? <p className="empty-list">Loading archive…</p> : filteredItems.length === 0 ? <div className="empty-list"><Archive size={26}/><strong>{query ? 'No matching notes' : 'Your archive is empty'}</strong><p>{query ? 'Try another search.' : 'Archived notes will appear here.'}</p></div> : filteredItems.map(item => <button key={item.id} className={`note-card archive-card ${item.id === activeItem?.id ? 'selected' : ''}`} onClick={() => setActiveId(item.id)}><div><strong>{item.title || 'Untitled note'}</strong><FileText size={13}/></div><p>{item.body.trim() || 'Empty note'}</p><footer><span>Archived {formatDate(item.archived_at)}</span><span>{item.tags.slice(0, 2).map(tag => `#${tag}`).join(' ')}</span></footer></button>)}</div>
    </section>
    <main className="editor-panel archive-detail-panel">{activeItem ? <><header className="editor-toolbar"><span className="archive-type"><FileText size={15}/> Archived note</span><div><button className="restore-button" onClick={restoreActive} disabled={working}><RotateCcw size={16}/>Restore</button><button className="delete-forever" onClick={() => setConfirming(true)} disabled={working}><Trash2 size={16}/>Delete forever</button></div></header><article className="archive-preview"><p className="kicker">ARCHIVED {formatDate(activeItem.archived_at).toUpperCase()}</p><h1>{activeItem.title || 'Untitled note'}</h1><div className="archive-preview-meta">{activeItem.tags.map(tag => <i key={tag}>#{tag}</i>)}</div><div className="archive-note-body">{activeItem.body || 'This note is empty.'}</div></article></> : <div className="editor-empty"><span><Archive size={28}/></span><h2>{loading ? 'Opening your archive…' : 'Nothing selected'}</h2><p>{loading ? 'Just a moment.' : 'Archive a note to keep it available here.'}</p></div>}</main>
    {confirming && activeItem && <ConfirmDialog title="Delete forever?" message={`“${activeItem.title || 'Untitled note'}” will be permanently deleted. This cannot be undone.`} confirmLabel="Delete forever" onConfirm={() => void permanentlyDeleteActive()} onCancel={() => setConfirming(false)}/>}
  </>
}
