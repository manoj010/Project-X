import { describe, expect, it, vi } from 'vitest'
import { byPinnedThenRecent, fetchAll, isDirty, mergeLoaded, notePayload, noteSnapshot, parseTags, saveNote, savedState } from './notes'
import type { Note, NoteStore, Saved } from './notes'

const note = (changes: Partial<Note> = {}): Note => ({ id: 'a', user_id: 'u', title: 'Title', content: 'Body', tags: [], collection: '', is_pinned: false, created_at: '2026-01-01T00:00:00Z', updated_at: 'v1', archived_at: null, ...changes })
const store = (changes: Partial<NoteStore> = {}): NoteStore => ({ update: async () => null, fetch: async () => null, ...changes })

describe('input handling', () => {
  it('parses tags, keeping inner spaces and dropping blanks, hashes and duplicates', () => {
    expect(parseTags('idea, my tag,, #idea , #todo,')).toEqual(['idea', 'my tag', 'todo'])
    expect(parseTags(Array.from({ length: 15 }, (_, i) => `t${i}`).join(','))).toHaveLength(10)
  })

  it('trims only what is sent to the server', () => {
    const draft = note({ title: '  ', collection: 'My ' })
    expect(notePayload(draft)).toMatchObject({ title: 'Untitled note', collection: 'My' })
    expect(draft).toMatchObject({ title: '  ', collection: 'My ' })
  })

  it('sorts pinned notes first, then the most recent', () => {
    const sorted = [note({ id: 'old', updated_at: '2026-01-01' }), note({ id: 'new', updated_at: '2026-02-01' }), note({ id: 'pin', updated_at: '2025-01-01', is_pinned: true })].sort(byPinnedThenRecent)
    expect(sorted.map(item => item.id)).toEqual(['pin', 'new', 'old'])
  })
})

describe('saveNote', () => {
  const original = note()
  const base = savedState(original)
  const edited = note({ content: 'Edited ' })

  it('writes against the known version and remembers the local text', async () => {
    const update = vi.fn<NoteStore['update']>(async () => note({ updated_at: 'v2' }))
    const result = await saveNote(store({ update }), edited, base, 'v2')
    expect(update).toHaveBeenCalledWith(edited, { ...notePayload(edited), updated_at: 'v2' }, 'v1')
    expect(result).toEqual({ kind: 'saved', saved: { snapshot: noteSnapshot(edited), updatedAt: 'v2' } })
  })

  it('reports a conflict instead of overwriting another device', async () => {
    const server = note({ content: 'Theirs', updated_at: 'v9' })
    const update = vi.fn<NoteStore['update']>(async () => null)
    expect(await saveNote(store({ update, fetch: async () => server }), edited, base)).toEqual({ kind: 'conflict', server })
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('reports a conflict when the note was deleted or archived elsewhere', async () => {
    expect(await saveNote(store(), edited, base)).toEqual({ kind: 'conflict', server: null })
    const archived = note({ archived_at: '2026-03-01' })
    expect(await saveNote(store({ fetch: async () => archived }), edited, base)).toEqual({ kind: 'conflict', server: archived })
  })

  it('writes again when only the version moved', async () => {
    const update = vi.fn<NoteStore['update']>().mockResolvedValueOnce(null).mockResolvedValueOnce(note({ updated_at: 'v3' }))
    const result = await saveNote(store({ update, fetch: async () => note({ updated_at: 'v2' }) }), edited, base)
    expect(update.mock.calls[1][2]).toBe('v2')
    expect(result.kind).toBe('saved')
  })

  it('accepts an earlier write whose response was lost', async () => {
    const server = note({ content: 'Edited ', updated_at: 'v2' })
    expect((await saveNote(store({ fetch: async () => server }), edited, base)).kind).toBe('saved')
  })

  it('returns an error, keeping the note unsaved, when the request fails', async () => {
    const failing = store({ update: async () => { throw new Error('offline') } })
    expect(await saveNote(failing, edited, base)).toEqual({ kind: 'error' })
  })
})

describe('mergeLoaded', () => {
  it('keeps unsaved edits and takes the server copy of everything else', () => {
    const saved = new Map<string, Saved>([['a', savedState(note())], ['b', savedState(note({ id: 'b' }))]])
    const merged = mergeLoaded([note({ content: 'Server' }), note({ id: 'b', content: 'Server' })], [note({ content: 'Mine' }), note({ id: 'b' })], saved)
    expect(merged.map(item => item.content)).toEqual(['Mine', 'Server'])
    expect(isDirty(merged[0], saved)).toBe(true)
    expect(isDirty(merged[1], saved)).toBe(false)
  })

  it('keeps an unsaved note that disappeared from the server', () => {
    const saved = new Map([['a', savedState(note())]])
    expect(mergeLoaded([], [note({ content: 'Mine' })], saved)).toHaveLength(1)
  })

  it('ignores a response older than a save, a new note or a removal', () => {
    const saved = new Map([['a', savedState(note())], ['gone', savedState(note({ id: 'gone' }))]])
    const before = new Map(saved)
    const written = note({ content: 'Just saved', updated_at: 'v2' })
    const created = note({ id: 'new' })
    saved.set('a', savedState(written)); saved.set('new', savedState(created)); saved.delete('gone')
    const merged = mergeLoaded([note(), note({ id: 'gone' })], [written, created], saved, before)
    expect(merged.map(item => item.content + item.id)).toEqual(['Bodynew', 'Just saveda'])
  })
})

describe('fetchAll', () => {
  const rows = Array.from({ length: 25 }, (_, i) => i)

  it('reads past the response cap, even a smaller one than requested', async () => {
    const result = await fetchAll(async from => ({ data: rows.slice(from, from + 7), error: null }), 10)
    expect(result).toEqual(rows)
  })

  it('throws on a failed page', async () => {
    await expect(fetchAll(async () => ({ data: null, error: new Error('nope') }))).rejects.toThrow('nope')
  })
})
