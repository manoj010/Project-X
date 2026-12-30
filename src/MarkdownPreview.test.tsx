import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MarkdownPreview } from './MarkdownPreview'

describe('MarkdownPreview', () => {
  it('renders headings, checklists and code', () => {
    const html = renderToStaticMarkup(<MarkdownPreview value={'# Head\n- [x] done\n```\ncode'}/>)
    expect(html).toContain('<h2>Head</h2>')
    expect(html).toContain('checked=""')
    expect(html).toContain('<pre><code>code</code></pre>')
  })

  it('never turns note text into HTML', () => {
    expect(renderToStaticMarkup(<MarkdownPreview value={'<img src=x onerror=alert(1)>'}/>)).toContain('&lt;img')
  })
})
