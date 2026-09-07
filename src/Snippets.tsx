import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Check, Clipboard, ClipboardCheck, Code2, Plus, Search, Star, Trash2 } from 'lucide-react'
import { supabase } from './supabase'

type Snippet = {
  id: string
  user_id: string
  title: string
  code: string
  language: string
  tags: string[]
  is_pinned: boolean
  created_at: string
  updated_at: string
}

const languages = ['plaintext', 'typescript', 'javascript', 'python', 'php', 'sql', 'html', 'css', 'json', 'bash', 'powershell', 'go', 'rust', 'java', 'csharp']
const snippetSnapshot = (snippet: Snippet) => JSON.stringify([snippet.title, snippet.code, snippet.language, snippet.tags, snippet.is_pinned])
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))

export function Snippets({ user }: { user: User }) {
  const [snippets, setSnippets] = useState<Snippet[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const [error, setError] = useState('')
  const savedSnapshots = useRef(new Map<string, string>())

  const activeSnippet = snippets.find(snippet => snippet.id === activeId) ?? null
  const filteredSnippets = useMemo(() => {
    const term = query.trim().toLowerCase()
    const matches = term ? snippets.filter(snippet => `${snippet.title} ${snippet.code} ${snippet.language} ${snippet.tags.join(' ')}`.toLowerCase().includes(term)) : snippets
    return [...matches].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || +new Date(b.updated_at) - +new Date(a.updated_at))
  }, [snippets, query])

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        document.querySelector<HTMLInputElement>('[aria-label="Search snippets"]')?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  useEffect(() => {
    let active = true
    async function loadSnippets() {
      if (!supabase) return
      const { data, error } = await supabase.from('snippets').select('*').eq('user_id', user.id).order('updated_at', { ascending: false })
      if (!active) return
      if (error) setError('Could not load your snippets. Please refresh and try again.')
      else {
        const loaded = (data ?? []) as Snippet[]
        loaded.forEach(snippet => savedSnapshots.current.set(snippet.id, snippetSnapshot(snippet)))
        setSnippets(loaded)
        setActiveId(loaded[0]?.id ?? null)
      }
      setLoading(false)
    }
    void loadSnippets()
    return () => { active = false }
  }, [user.id])

  const persistSnippet = useCallback(async (snippet: Snippet) => {
    if (!supabase || savedSnapshots.current.get(snippet.id) === snippetSnapshot(snippet)) return
    setSaveState('saving')
    const changes = {
      title: snippet.title.trim() || 'Untitled snippet',
      code: snippet.code,
      language: snippet.language,
      tags: snippet.tags,
      is_pinned: snippet.is_pinned,
      updated_at: new Date().toISOString(),
    }
    const { data, error } = await supabase.from('snippets').update(changes).eq('id', snippet.id).eq('user_id', user.id).select().single()
    if (error) { setSaveState('error'); return }
    const saved = data as Snippet
    savedSnapshots.current.set(saved.id, snippetSnapshot(saved))
    setSnippets(current => current.map(item => item.id === saved.id && snippetSnapshot(item) === snippetSnapshot(snippet) ? saved : item))
    setSaveState('saved')
  }, [user.id])

  useEffect(() => {
    if (!activeSnippet || savedSnapshots.current.get(activeSnippet.id) === snippetSnapshot(activeSnippet)) return
    setSaveState('saving')
    const timer = window.setTimeout(() => void persistSnippet(activeSnippet), 650)
    return () => window.clearTimeout(timer)
  }, [activeSnippet, persistSnippet])

  async function createSnippet() {
    if (!supabase || creating) return
    setCreating(true); setError('')
    const { data, error } = await supabase.from('snippets').insert({ user_id: user.id, title: 'Untitled snippet' }).select().single()
    if (error) setError('Could not create a snippet. Please try again.')
    else {
      const snippet = data as Snippet
      savedSnapshots.current.set(snippet.id, snippetSnapshot(snippet))
      setSnippets(current => [snippet, ...current]); setActiveId(snippet.id); setQuery('')
    }
    setCreating(false)
  }

  function updateActive(changes: Partial<Snippet>) {
    if (!activeId) return
    setCopyState('idle')
    setSnippets(current => current.map(snippet => snippet.id === activeId ? { ...snippet, ...changes } : snippet))
  }

  async function copyActive() {
    if (!activeSnippet) return
    try {
      await navigator.clipboard.writeText(activeSnippet.code)
      setCopyState('copied')
      window.setTimeout(() => setCopyState('idle'), 1600)
    } catch { setCopyState('error') }
  }

  async function deleteActive() {
    if (!supabase || !activeSnippet || !window.confirm(`Delete “${activeSnippet.title || 'Untitled snippet'}”? This cannot be undone.`)) return
    const { error } = await supabase.from('snippets').delete().eq('id', activeSnippet.id).eq('user_id', user.id)
    if (error) { setError('Could not delete the snippet. Please try again.'); return }
    savedSnapshots.current.delete(activeSnippet.id)
    const remaining = snippets.filter(snippet => snippet.id !== activeSnippet.id)
    setSnippets(remaining); setActiveId(remaining[0]?.id ?? null)
  }

  return <>
    <section className="notes-panel snippets-panel">
      <header><div><p className="kicker">LIBRARY</p><h2>Snippets</h2></div><button className="new-note" onClick={createSnippet} disabled={creating}><Plus size={17}/>{creating ? 'Creating…' : 'New snippet'}</button></header>
      <label className="search-box"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search snippets…" aria-label="Search snippets"/><kbd>⌘ K</kbd></label>
      {error && <p className="panel-error" role="alert">{error}</p>}
      <div className="note-list">
        {loading ? <p className="empty-list">Loading snippets…</p> : filteredSnippets.length === 0 ? <div className="empty-list"><Code2 size={26}/><strong>{query ? 'No matching snippets' : 'Your snippet library is ready'}</strong><p>{query ? 'Try another search.' : 'Save code you want to reuse.'}</p></div> : filteredSnippets.map(snippet =>
          <button key={snippet.id} className={`note-card snippet-card ${snippet.id === activeId ? 'selected' : ''}`} onClick={() => { setActiveId(snippet.id); setCopyState('idle') }}>
            <div><strong>{snippet.title || 'Untitled snippet'}</strong>{snippet.is_pinned && <Star size={13} fill="currentColor"/>}</div>
            <code>{snippet.code.trim() || '// Add reusable code…'}</code>
            <footer><span>{formatDate(snippet.updated_at)}</span><span className="language-badge">{snippet.language}</span></footer>
          </button>)}
      </div>
    </section>

    <main className="editor-panel snippet-editor-panel">
      {activeSnippet ? <>
        <header className="editor-toolbar"><span className={`save-status ${saveState}`}><Check size={14}/>{saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Save failed' : 'Saved'}</span><div><button className={`copy-button ${copyState}`} onClick={copyActive}>{copyState === 'copied' ? <ClipboardCheck size={16}/> : <Clipboard size={16}/>} {copyState === 'copied' ? 'Copied' : copyState === 'error' ? 'Copy failed' : 'Copy code'}</button><button className={`icon-button ${activeSnippet.is_pinned ? 'pinned' : ''}`} onClick={() => updateActive({ is_pinned: !activeSnippet.is_pinned })} title="Pin snippet"><Star size={18} fill={activeSnippet.is_pinned ? 'currentColor' : 'none'}/></button><button className="icon-button danger" onClick={deleteActive} title="Delete snippet"><Trash2 size={18}/></button></div></header>
        <article className="note-editor snippet-editor">
          <input className="title-input" value={activeSnippet.title} onChange={event => updateActive({ title: event.target.value })} onBlur={() => void persistSnippet(activeSnippet)} maxLength={200} placeholder="Untitled snippet" aria-label="Snippet title"/>
          <div className="snippet-meta"><span>Created {formatDate(activeSnippet.created_at)}</span><span>•</span><label>Language <select value={activeSnippet.language} onChange={event => updateActive({ language: event.target.value })} aria-label="Snippet language">{languages.map(language => <option key={language} value={language}>{language}</option>)}</select></label><span>•</span><span>{activeSnippet.code.split('\n').length} lines</span></div>
          <textarea className="code-input" value={activeSnippet.code} onChange={event => updateActive({ code: event.target.value })} onBlur={() => void persistSnippet(activeSnippet)} placeholder="// Paste or write reusable code…" aria-label="Snippet code" spellCheck={false} autoFocus/>
          <label className="tags-editor"><span>Tags</span><input value={activeSnippet.tags.join(', ')} onChange={event => updateActive({ tags: [...new Set(event.target.value.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 10) })} onBlur={() => void persistSnippet(activeSnippet)} placeholder="api, auth, utility" aria-label="Snippet tags"/></label>
        </article>
      </> : <div className="editor-empty"><span><Code2 size={28}/></span><h2>{loading ? 'Opening your snippets…' : 'Choose a snippet'}</h2><p>{loading ? 'Just a moment.' : 'Select a snippet or create one to get started.'}</p>{!loading && <button className="new-note" onClick={createSnippet}><Plus size={17}/>Create snippet</button>}</div>}
    </main>
  </>
}
