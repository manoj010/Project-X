import type { ReactNode } from 'react'

function inline(value: string): ReactNode[] {
  return value.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    if (part.startsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    return part
  })
}

export function MarkdownPreview({ value }: { value: string }) {
  const output: ReactNode[] = []
  let code: string[] | null = null
  value.split('\n').forEach((line, index) => {
    if (line.startsWith('```')) {
      if (code) { output.push(<pre key={`code-${index}`}><code>{code.join('\n')}</code></pre>); code = null } else code = []
      return
    }
    if (code) { code.push(line); return }
    const heading = line.match(/^(#{1,3})\s+(.+)/)
    if (heading) {
      const Heading = `h${heading[1].length + 1}` as 'h2' | 'h3' | 'h4'
      output.push(<Heading key={index}>{inline(heading[2])}</Heading>); return
    }
    const task = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.+)/)
    if (task) { output.push(<label className="markdown-task" key={index}><input type="checkbox" checked={task[1].toLowerCase() === 'x'} readOnly/>{inline(task[2])}</label>); return }
    const bullet = line.match(/^\s*[-*]\s+(.+)/)
    if (bullet) { output.push(<div className="markdown-bullet" key={index}>• <span>{inline(bullet[1])}</span></div>); return }
    output.push(line ? <p key={index}>{inline(line)}</p> : <br key={index}/>)
  })
  const trailingCode = code as string[] | null
  if (trailingCode) output.push(<pre key="code-final"><code>{trailingCode.join('\n')}</code></pre>)
  return <div className="markdown-preview">{output}</div>
}
