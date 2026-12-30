import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'
import { byPinnedThenRecent, fetchAll, isDirty, mergeLoaded, saveNote, savedState } from './notes'
import type { Note, NoteStore, Saved } from './notes'

const AUTOSAVE_MS = 650
const RETRY_MS = 8000

export function useNotes(userId: string, visible: boolean, online: boolean) {
  const [notes, setNotes] = useState<Note[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(0)
  const [failedAt, setFailedAt] = useState(0)
  const [conflicts, setConflicts] = useState<Record<string, Note | null>>({})
  const [saved] = useState(() => new Map<string, Saved>())
  const notesRef = useRef(notes)
  const conflictsRef = useRef(conflicts)
  const inFlight = useRef(new Map<string, Promise<void>>())

  const commit = useCallback((change: (current: Note[]) => Note[]) => {
    notesRef.current = change(notesRef.current)
    setNotes(notesRef.current)
  }, [])

  const settleConflict = useCallback((id: string, server?: Note | null) => {
    const next = { ...conflictsRef.current }
    if (server === undefined) delete next[id]
    else next[id] = server
    conflictsRef.current = next
    setConflicts(next)
  }, [])

  const store = useMemo<NoteStore>(() => ({
    async update(note, changes, version) {
      if (!supabase) throw new Error('Not configured')
      const { data, error } = await supabase.from('notes').update(changes).eq('id', note.id).eq('user_id', userId).eq('updated_at', version).is('archived_at', null).select().maybeSingle()
      if (error) throw error
      return data as Note | null
    },
    async fetch(note) {
      if (!supabase) throw new Error('Not configured')
      const { data, error } = await supabase.from('notes').select('*').eq('id', note.id).eq('user_id', userId).maybeSingle()
      if (error) throw error
      return data as Note | null
    },
  }), [userId])

  // One write per note at a time, so an older save can never land after a newer one.
  const save = useCallback(function run(id: string): Promise<void> {
    const running = inFlight.current.get(id)
    if (running) return running.then(() => run(id))
    const note = notesRef.current.find(item => item.id === id)
    const base = saved.get(id)
    if (!note || !base || !navigator.onLine || id in conflictsRef.current || !isDirty(note, saved)) return Promise.resolve()
    setSaving(count => count + 1)
    const request = saveNote(store, note, base).then(result => {
      inFlight.current.delete(id)
      setSaving(count => count - 1)
      if (result.kind === 'saved') {
        saved.set(id, result.saved)
        setFailedAt(0)
        commit(current => current.map(item => item.id === id ? { ...item, updated_at: result.saved.updatedAt } : item))
      } else if (result.kind === 'conflict') settleConflict(id, result.server)
      else setFailedAt(Date.now())
    })
    inFlight.current.set(id, request)
    return request
  }, [saved, store, commit, settleConflict])

  const flush = useCallback(async () => {
    await Promise.all(notesRef.current.filter(note => isDirty(note, saved)).map(note => save(note.id)))
    return !notesRef.current.some(note => isDirty(note, saved))
  }, [saved, save])

  // Every unsaved note is saved, not only the open one, including after reconnecting.
  useEffect(() => {
    if (!online) return
    const timer = window.setTimeout(() => void flush(), AUTOSAVE_MS)
    return () => window.clearTimeout(timer)
  }, [notes, online, flush])

  useEffect(() => {
    if (!failedAt || !online) return
    const timer = window.setTimeout(() => void flush(), RETRY_MS)
    return () => window.clearTimeout(timer)
  }, [failedAt, online, flush])

  useEffect(() => {
    if (!visible) return
    let active = true
    async function load() {
      const client = supabase
      if (!client) return
      const before = new Map(saved)
      try {
        const server = await fetchAll<Note>((from, to) => client.from('notes').select('*').eq('user_id', userId).is('archived_at', null).order('updated_at', { ascending: false }).order('id').range(from, to))
        if (!active) return
        commit(current => mergeLoaded(server, current, saved, before))
        setError('')
        setActiveId(current => notesRef.current.some(note => note.id === current) ? current : [...notesRef.current].sort(byPinnedThenRecent)[0]?.id ?? null)
      } catch {
        if (active) setError('Could not load your notes. Check your connection and try again.')
      }
      if (active) setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId, visible, online, saved, commit])

  const unsaved = notes.some(note => isDirty(note, saved))

  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  const update = useCallback((id: string, changes: Partial<Note>) => commit(current => current.map(note => note.id === id ? { ...note, ...changes } : note)), [commit])

  const remove = useCallback((id: string) => {
    saved.delete(id)
    settleConflict(id)
    commit(current => current.filter(note => note.id !== id))
  }, [saved, commit, settleConflict])

  const create = useCallback(async (values: Pick<Note, 'title' | 'collection' | 'is_pinned'> & Partial<Pick<Note, 'content' | 'tags'>>) => {
    if (!supabase) return null
    const { data, error } = await supabase.from('notes').insert({ ...values, user_id: userId }).select().single()
    if (error) { setError('Could not create a note. Please try again.'); return null }
    const note = data as Note
    saved.set(note.id, savedState(note))
    setError('')
    commit(current => [note, ...current])
    setActiveId(note.id)
    return note
  }, [userId, saved, commit])

  const archive = useCallback(async (id: string) => {
    if (!supabase || !navigator.onLine) return
    await save(id)
    const note = notesRef.current.find(item => item.id === id)
    if (!note || isDirty(note, saved)) { setError('Save this note before archiving it.'); return }
    const { error } = await supabase.from('notes').update({ archived_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId)
    if (error) { setError('Could not archive the note. Please try again.'); return }
    setError('')
    remove(id)
  }, [userId, saved, save, remove])

  const keepMine = useCallback(async (id: string) => {
    const server = conflictsRef.current[id]
    const mine = notesRef.current.find(note => note.id === id)
    if (!mine) return
    if (server && !server.archived_at) {
      saved.set(id, savedState(server))
      settleConflict(id)
      await save(id)
      return
    }
    // Archived or deleted elsewhere: keep the text as a new note.
    const copy = await create({ title: mine.title.trim() || 'Untitled note', content: mine.content, tags: mine.tags, collection: mine.collection.trim(), is_pinned: mine.is_pinned })
    if (copy) remove(id)
  }, [saved, save, create, remove, settleConflict])

  const takeTheirs = useCallback((id: string) => {
    const server = conflictsRef.current[id]
    if (!server || server.archived_at) { remove(id); return }
    saved.set(id, savedState(server))
    settleConflict(id)
    commit(current => current.map(note => note.id === id ? server : note))
  }, [saved, commit, remove, settleConflict])

  return { notes, activeId, setActiveId, loading, error, saving: saving > 0, failed: failedAt > 0, unsaved, conflicts, isUnsaved: (note: Note) => isDirty(note, saved), update, flush, create, archive, keepMine, takeTheirs }
}
