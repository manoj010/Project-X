export type Note = { id: string; user_id: string; title: string; content: string; tags: string[]; collection: string; is_pinned: boolean; created_at: string; updated_at: string; archived_at: string | null }

/** The last state known to be on the server: what it contained and which version it was. */
export type Saved = { snapshot: string; updatedAt: string }

export const noteSnapshot = (note: Note) => JSON.stringify([note.title, note.content, note.tags, note.collection, note.is_pinned])
export const savedState = (note: Note): Saved => ({ snapshot: noteSnapshot(note), updatedAt: note.updated_at })
export const isDirty = (note: Note, saved: Map<string, Saved>) => saved.get(note.id)?.snapshot !== noteSnapshot(note)

export const parseTags = (value: string) => [...new Set(value.split(',').map(tag => tag.trim().replace(/^#+/, '').trim()).filter(Boolean))].slice(0, 10)

// Trimming happens only on the way out, so the text being typed is never rewritten.
export const notePayload = (note: Note) => ({ title: note.title.trim() || 'Untitled note', content: note.content, tags: note.tags, collection: note.collection.trim(), is_pinned: note.is_pinned })

export const byPinnedThenRecent = (a: Note, b: Note) => Number(b.is_pinned) - Number(a.is_pinned) || +new Date(b.updated_at) - +new Date(a.updated_at)

/**
 * Combines a fresh server list with local state, never overwriting unsaved edits. Updates `saved` for notes taken from the server.
 * `before` is `saved` as it was when the request started: anything created, saved or removed since is newer than the response.
 */
export function mergeLoaded(server: Note[], local: Note[], saved: Map<string, Saved>, before: ReadonlyMap<string, Saved> = saved) {
  const newer = (id: string) => saved.get(id) !== before.get(id)
  const keep = new Map(local.filter(note => isDirty(note, saved) || newer(note.id)).map(note => [note.id, note]))
  const merged = server.flatMap(note => {
    const mine = keep.get(note.id)
    if (mine) { keep.delete(note.id); return [mine] }
    if (newer(note.id)) return []
    saved.set(note.id, savedState(note))
    return [note]
  })
  // Left over: created during the request, or edited here but archived or deleted elsewhere (saving reports that).
  return [...keep.values(), ...merged]
}

export type NoteStore = {
  /** Writes only if the note is still active and at `version`. Resolves to null when it is not. */
  update: (note: Note, changes: ReturnType<typeof notePayload> & { updated_at: string }, version: string) => Promise<Note | null>
  fetch: (note: Note) => Promise<Note | null>
}

export type SaveResult =
  | { kind: 'saved'; saved: Saved }
  | { kind: 'conflict'; server: Note | null }
  | { kind: 'error' }

export async function saveNote(store: NoteStore, note: Note, base: Saved, now = new Date().toISOString()): Promise<SaveResult> {
  const changes = { ...notePayload(note), updated_at: now }
  const done = (updatedAt: string): SaveResult => ({ kind: 'saved', saved: { snapshot: noteSnapshot(note), updatedAt } })
  try {
    const written = await store.update(note, changes, base.updatedAt)
    if (written) return done(written.updated_at)
    const server = await store.fetch(note)
    if (!server || server.archived_at) return { kind: 'conflict', server }
    // An earlier write reached the server but its response was lost.
    if (noteSnapshot(server) === noteSnapshot({ ...note, ...notePayload(note) })) return done(server.updated_at)
    // Only the version moved (for example archive then restore), so it is safe to write again.
    if (noteSnapshot(server) === base.snapshot) {
      const retried = await store.update(note, changes, server.updated_at)
      if (retried) return done(retried.updated_at)
    }
    return { kind: 'conflict', server }
  } catch {
    return { kind: 'error' }
  }
}

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>

/** Reads every row. The API caps each response, so keep asking until a page comes back empty. */
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>, size = 1000): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + size - 1)
    if (error) throw error
    if (!data?.length) return rows
    rows.push(...data)
  }
}
