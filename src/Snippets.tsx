import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Archive, Check, Clipboard, ClipboardCheck, Code2, CopyPlus, Download, Eye, Plus, Search, Sparkles, Star } from 'lucide-react'
import { supabase } from './supabase'
import { CodePreview } from './CodePreview'
import { downloadText, formatSnippet } from './workspaceUtils'

type Snippet = { id: string; user_id: string; title: string; code: string; language: string; tags: string[]; collection: string; is_pinned: boolean; created_at: string; updated_at: string; archived_at: string | null }
const languages = ['plaintext', 'typescript', 'javascript', 'python', 'php', 'sql', 'html', 'css', 'json', 'bash', 'powershell', 'go', 'rust', 'java', 'csharp', 'cpp', 'ruby', 'kotlin', 'swift', 'dart', 'yaml', 'markdown', 'dockerfile']
const snapshot = (item: Snippet) => JSON.stringify([item.title, item.code, item.language, item.tags, item.collection, item.is_pinned])
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))

export function Snippets({ user }: { user: User }) {
  const [items, setItems] = useState<Snippet[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [collectionFilter, setCollectionFilter] = useState('')
  const [languageFilter, setLanguageFilter] = useState('')
  const [dateFilter, setDateFilter] = useState(0)
  const [pinnedOnly, setPinnedOnly] = useState(false)
  const [filterNow] = useState(() => Date.now())
  const [preview, setPreview] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const [error, setError] = useState('')
  const saved = useRef(new Map<string, string>())
  const activeItem = items.find(item => item.id === activeId) ?? null
  const collections = useMemo(() => [...new Set(items.map(item => item.collection).filter(Boolean))].sort(), [items])
  const filtered = useMemo(() => { const term = query.trim().toLowerCase(); const cutoff = dateFilter ? filterNow - dateFilter * 86400000 : 0; return items.filter(item => (!term || `${item.title} ${item.code} ${item.language} ${item.tags.join(' ')} ${item.collection}`.toLowerCase().includes(term)) && (!collectionFilter || item.collection === collectionFilter) && (!languageFilter || item.language === languageFilter) && (!pinnedOnly || item.is_pinned) && (!cutoff || +new Date(item.updated_at) >= cutoff)).sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || +new Date(b.updated_at) - +new Date(a.updated_at)) }, [items, query, collectionFilter, languageFilter, dateFilter, pinnedOnly, filterNow])

  useEffect(() => {
    const focus = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); document.querySelector<HTMLInputElement>('[aria-label="Search snippets"]')?.focus() } }
    window.addEventListener('keydown', focus); return () => window.removeEventListener('keydown', focus)
  }, [])
  useEffect(() => { let mounted = true; void supabase?.from('snippets').select('*').eq('user_id', user.id).is('archived_at', null).order('updated_at', { ascending: false }).then(({ data, error }) => { if (!mounted) return; if (error) setError('Could not load your snippets.'); else { const loaded = (data ?? []) as Snippet[]; loaded.forEach(item => saved.current.set(item.id, snapshot(item))); setItems(loaded); setActiveId(loaded[0]?.id ?? null) } setLoading(false) }); return () => { mounted = false } }, [user.id])

  const persist = useCallback(async (item: Snippet) => {
    if (!supabase || saved.current.get(item.id) === snapshot(item)) return
    setSaveState('saving'); const changes = { title: item.title.trim() || 'Untitled snippet', code: item.code, language: item.language, tags: item.tags, collection: item.collection.trim(), is_pinned: item.is_pinned, updated_at: new Date().toISOString() }
    const { data, error } = await supabase.from('snippets').update(changes).eq('id', item.id).eq('user_id', user.id).select().single()
    if (error) { setSaveState('error'); return }
    const stored = data as Snippet; saved.current.set(stored.id, snapshot(stored)); setItems(current => current.map(value => value.id === stored.id && snapshot(value) === snapshot(item) ? stored : value)); setSaveState('saved')
  }, [user.id])
  useEffect(() => { if (!activeItem || saved.current.get(activeItem.id) === snapshot(activeItem)) return; setSaveState('saving'); const timer = window.setTimeout(() => void persist(activeItem), 650); return () => clearTimeout(timer) }, [activeItem, persist])

  async function createSnippet(source?: Snippet) {
    if (!supabase || busy) return
    setBusy(true); setError(''); const payload = source ? { user_id: user.id, title: `${source.title} copy`, code: source.code, language: source.language, tags: source.tags, collection: source.collection } : { user_id: user.id, title: 'Untitled snippet', code: '', language: 'plaintext', tags: [], collection: collectionFilter }
    const { data, error } = await supabase.from('snippets').insert(payload).select().single()
    if (error) setError('Could not create a snippet.')
    else { const item = data as Snippet; saved.current.set(item.id, snapshot(item)); setItems(current => [item, ...current]); setActiveId(item.id); setQuery(''); setPreview(false) }
    setBusy(false)
  }
  function update(changes: Partial<Snippet>) { if (activeId) { setCopyState('idle'); setItems(current => current.map(item => item.id === activeId ? { ...item, ...changes } : item)) } }
  async function copy() { if (!activeItem) return; try { await navigator.clipboard.writeText(activeItem.code); setCopyState('copied'); setTimeout(() => setCopyState('idle'), 1600) } catch { setCopyState('error') } }
  async function archive() { if (!supabase || !activeItem) return; const { error } = await supabase.from('snippets').update({ archived_at: new Date().toISOString() }).eq('id', activeItem.id).eq('user_id', user.id); if (error) { setError('Could not archive the snippet.'); return } saved.current.delete(activeItem.id); const remaining = items.filter(item => item.id !== activeItem.id); setItems(remaining); setActiveId(remaining[0]?.id ?? null) }
  function formatCode() { if (activeItem) update({ code: formatSnippet(activeItem.code, activeItem.language) }) }
  function exportCode() { if (activeItem) downloadText(`${activeItem.title.replace(/[^a-z0-9-_]+/gi, '-') || 'snippet'}.${activeItem.language === 'typescript' ? 'ts' : activeItem.language === 'javascript' ? 'js' : activeItem.language === 'python' ? 'py' : activeItem.language === 'plaintext' ? 'txt' : activeItem.language}`, activeItem.code) }

  return <><section className="notes-panel snippets-panel"><header><div><p className="kicker">LIBRARY</p><h2>Snippets</h2></div><button className="new-note" onClick={() => void createSnippet()} disabled={busy}><Plus size={17}/>New snippet</button></header><label className="search-box"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search snippets…" aria-label="Search snippets"/><kbd>⌘ K</kbd></label><div className="library-filters"><select value={collectionFilter} onChange={event => setCollectionFilter(event.target.value)} aria-label="Filter snippets by collection"><option value="">All collections</option>{collections.map(value => <option key={value}>{value}</option>)}</select><select value={languageFilter} onChange={event => setLanguageFilter(event.target.value)} aria-label="Filter snippets by language"><option value="">All languages</option>{languages.map(value => <option key={value}>{value}</option>)}</select><select value={dateFilter} onChange={event => setDateFilter(Number(event.target.value))} aria-label="Filter snippets by date"><option value="0">Any date</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select><label className="toggle-filter"><input type="checkbox" checked={pinnedOnly} onChange={event => setPinnedOnly(event.target.checked)}/>Pinned only</label></div>{error && <p className="panel-error">{error}</p>}<div className="note-list">{loading ? <p className="empty-list">Loading snippets…</p> : filtered.length === 0 ? <div className="empty-list"><Code2 size={26}/><strong>No matching snippets</strong><p>Save code you want to reuse.</p></div> : filtered.map(item => <button key={item.id} className={`note-card snippet-card ${item.id === activeId ? 'selected' : ''}`} onClick={() => { setActiveId(item.id); setPreview(false) }}><div><strong>{item.title}</strong>{item.is_pinned && <Star size={13} fill="currentColor"/>}</div><code>{item.code.trim() || '// Add reusable code…'}</code><footer><span>{item.collection || formatDate(item.updated_at)}</span><span className="language-badge">{item.language}</span></footer></button>)}</div></section>
    <main className="editor-panel snippet-editor-panel">{activeItem ? <><header className="editor-toolbar"><span className={`save-status ${saveState}`}><Check size={14}/>{saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Save failed' : 'Saved'}</span><div><button className={`copy-button ${copyState}`} onClick={copy}>{copyState === 'copied' ? <ClipboardCheck size={16}/> : <Clipboard size={16}/>} {copyState === 'copied' ? 'Copied' : 'Copy'}</button><button className="icon-button" onClick={formatCode} title="Format code"><Sparkles size={18}/></button><button className={`icon-button ${preview ? 'pinned' : ''}`} onClick={() => setPreview(value => !value)} title="Toggle highlighted preview"><Eye size={18}/></button><button className="icon-button" onClick={() => void createSnippet(activeItem)} title="Duplicate snippet"><CopyPlus size={18}/></button><button className="icon-button" onClick={exportCode} title="Export snippet"><Download size={18}/></button><button className={`icon-button ${activeItem.is_pinned ? 'pinned' : ''}`} onClick={() => update({ is_pinned: !activeItem.is_pinned })} title="Pin snippet"><Star size={18} fill={activeItem.is_pinned ? 'currentColor' : 'none'}/></button><button className="icon-button danger" onClick={archive} title="Archive snippet"><Archive size={18}/></button></div></header><article className="note-editor snippet-editor"><input className="title-input" value={activeItem.title} onChange={event => update({ title: event.target.value })} onBlur={() => void persist(activeItem)} aria-label="Snippet title"/><div className="snippet-meta"><span>Created {formatDate(activeItem.created_at)}</span><span>•</span><label>Language <select value={activeItem.language} onChange={event => update({ language: event.target.value })} aria-label="Snippet language">{languages.map(value => <option key={value}>{value}</option>)}</select></label><span>•</span><span>{activeItem.code.split('\n').length} lines</span></div>{preview ? <CodePreview code={activeItem.code} language={activeItem.language}/> : <textarea className="code-input" value={activeItem.code} onChange={event => update({ code: event.target.value })} onBlur={() => void persist(activeItem)} aria-label="Snippet code" spellCheck={false}/>}<div className="organization-fields"><label>Collection<input value={activeItem.collection} onChange={event => update({ collection: event.target.value })} onBlur={() => void persist(activeItem)} list="snippet-collections" maxLength={80}/><datalist id="snippet-collections">{collections.map(value => <option key={value}/>)}</datalist></label><label>Tags<input value={activeItem.tags.join(', ')} onChange={event => update({ tags: [...new Set(event.target.value.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 10) })} onBlur={() => void persist(activeItem)}/></label></div></article></> : <div className="editor-empty"><span><Code2 size={28}/></span><h2>Choose a snippet</h2><button className="new-note" onClick={() => void createSnippet()}><Plus size={17}/>Create snippet</button></div>}</main></>
}
