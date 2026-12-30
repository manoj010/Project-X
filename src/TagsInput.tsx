import { useState } from 'react'
import { parseTags } from './notes'

// Keeps the raw text while typing; rebuilding it from the parsed tags would swallow commas and spaces.
export function TagsInput({ tags, onChange, onBlur }: { tags: string[]; onChange: (tags: string[]) => void; onBlur: () => void }) {
  const [draft, setDraft] = useState(() => tags.join(', '))
  const [known, setKnown] = useState(tags)
  if (known !== tags) {
    setKnown(tags)
    if (JSON.stringify(parseTags(draft)) !== JSON.stringify(tags)) setDraft(tags.join(', '))
  }
  return <input value={draft} onChange={event => { setDraft(event.target.value); onChange(parseTags(event.target.value)) }} onBlur={() => { setDraft(tags.join(', ')); onBlur() }} placeholder="idea, setup, todo"/>
}
