import { useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Archive, Code2, FileText, RotateCcw, Search, Trash2 } from 'lucide-react'
import { supabase } from './supabase'

type ArchivedItem = { id: string; kind: 'note' | 'snippet'; title: string; body: string; detail: string; tags: string[]; archived_at: string }
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value))

export function ArchiveView({ user }: { user: User }) {
  const [items, setItems] = useState<ArchivedItem[]>([])
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'note' | 'snippet'>('all')
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const activeItem = items.find(item => `${item.kind}:${item.id}` === activeKey) ?? null
  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase()
    return items.filter(item => (filter === 'all' || item.kind === filter) && (!term || `${item.title} ${item.body} ${item.detail} ${item.tags.join(' ')}`.toLowerCase().includes(term)))
  }, [items, query, filter])

  useEffect(() => {
    let active = true
    async function loadArchive() {
      if (!supabase) return
      const [notesResult, snippetsResult] = await Promise.all([
        supabase.from('notes').select('id,title,content,tags,archived_at').eq('user_id', user.id).not('archived_at', 'is', null),
        supabase.from('snippets').select('id,title,code,language,tags,archived_at').eq('user_id', user.id).not('archived_at', 'is', null),
      ])
      if (!active) return
      if (notesResult.error || snippetsResult.error) setError('Could not load your archive. Please refresh and try again.')
      else {
        const loaded: ArchivedItem[] = [
          ...(notesResult.data ?? []).map(note => ({ id: note.id, kind: 'note' as const, title: note.title, body: note.content, detail: 'Note', tags: note.tags, archived_at: note.archived_at as string })),
          ...(snippetsResult.data ?? []).map(snippet => ({ id: snippet.id, kind: 'snippet' as const, title: snippet.title, body: snippet.code, detail: snippet.language, tags: snippet.tags, archived_at: snippet.archived_at as string })),
        ].sort((a, b) => +new Date(b.archived_at) - +new Date(a.archived_at))
        setItems(loaded)
        setActiveKey(loaded[0] ? `${loaded[0].kind}:${loaded[0].id}` : null)
      }
      setLoading(false)
    }
    void loadArchive()
    return () => { active = false }
  }, [user.id])

  function removeActive(item: ArchivedItem) {
    const remaining = items.filter(current => current.id !== item.id || current.kind !== item.kind)
    setItems(remaining)
    setActiveKey(remaining[0] ? `${remaining[0].kind}:${remaining[0].id}` : null)
  }

  async function restoreActive() {
    if (!supabase || !activeItem || working) return
    setWorking(true); setError('')
    const table = activeItem.kind === 'note' ? 'notes' : 'snippets'
    const { error } = await supabase.from(table).update({ archived_at: null, updated_at: new Date().toISOString() }).eq('id', activeItem.id).eq('user_id', user.id)
    if (error) setError(`Could not restore this ${activeItem.kind}. Please try again.`)
    else removeActive(activeItem)
    setWorking(false)
  }

  async function permanentlyDeleteActive() {
    if (!supabase || !activeItem || working || !window.confirm(`Permanently delete “${activeItem.title || `Untitled ${activeItem.kind}`}”? This cannot be undone.`)) return
    setWorking(true); setError('')
    const table = activeItem.kind === 'note' ? 'notes' : 'snippets'
    const { error } = await supabase.from(table).delete().eq('id', activeItem.id).eq('user_id', user.id)
    if (error) setError(`Could not permanently delete this ${activeItem.kind}. Please try again.`)
    else removeActive(activeItem)
    setWorking(false)
  }

  return <>
    <section className="notes-panel archive-panel">
      <header><div><p className="kicker">RECOVER</p><h2>Archive</h2></div></header>
      <label className="search-box"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search archive…" aria-label="Search archive"/></label>
      <div className="archive-filters" role="group" aria-label="Archive type">{(['all', 'note', 'snippet'] as const).map(value => <button key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{value === 'all' ? 'All' : `${value[0].toUpperCase()}${value.slice(1)}s`}</button>)}</div>
      {error && <p className="panel-error" role="alert">{error}</p>}
      <div className="note-list">{loading ? <p className="empty-list">Loading archive…</p> : filteredItems.length === 0 ? <div className="empty-list"><Archive size={26}/><strong>{query || filter !== 'all' ? 'No matching items' : 'Your archive is empty'}</strong><p>{query || filter !== 'all' ? 'Try another search or filter.' : 'Archived notes and snippets will appear here.'}</p></div> : filteredItems.map(item => <button key={`${item.kind}:${item.id}`} className={`note-card archive-card ${`${item.kind}:${item.id}` === activeKey ? 'selected' : ''}`} onClick={() => setActiveKey(`${item.kind}:${item.id}`)}><div><strong>{item.title || `Untitled ${item.kind}`}</strong>{item.kind === 'note' ? <FileText size={13}/> : <Code2 size={13}/>}</div><p>{item.body.trim() || `Empty ${item.kind}`}</p><footer><span>Archived {formatDate(item.archived_at)}</span><span>{item.detail}</span></footer></button>)}</div>
    </section>
    <main className="editor-panel archive-detail-panel">{activeItem ? <><header className="editor-toolbar"><span className="archive-type">{activeItem.kind === 'note' ? <FileText size={15}/> : <Code2 size={15}/>} Archived {activeItem.kind}</span><div><button className="restore-button" onClick={restoreActive} disabled={working}><RotateCcw size={16}/>Restore</button><button className="delete-forever" onClick={permanentlyDeleteActive} disabled={working}><Trash2 size={16}/>Delete forever</button></div></header><article className="archive-preview"><p className="kicker">ARCHIVED {formatDate(activeItem.archived_at).toUpperCase()}</p><h1>{activeItem.title || `Untitled ${activeItem.kind}`}</h1><div className="archive-preview-meta"><span>{activeItem.detail}</span>{activeItem.tags.map(tag => <i key={tag}>#{tag}</i>)}</div>{activeItem.kind === 'snippet' ? <pre><code>{activeItem.body || '// Empty snippet'}</code></pre> : <div className="archive-note-body">{activeItem.body || 'This note is empty.'}</div>}</article></> : <div className="editor-empty"><span><Archive size={28}/></span><h2>{loading ? 'Opening your archive…' : 'Nothing selected'}</h2><p>{loading ? 'Just a moment.' : 'Archive a note or snippet to keep it available here.'}</p></div>}</main>
  </>
}
