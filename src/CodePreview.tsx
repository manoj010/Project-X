export function CodePreview({ code, language }: { code: string; language: string }) {
  const tokens = code.split(/(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|if|else|async|await|class|import|from|export|def|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|true|false|null)\b|\b\d+(?:\.\d+)?\b)/gim)
  return <pre className="highlighted-code" data-language={language}><code>{tokens.map((token, index) => {
    const className = /^(\/\/|#)/.test(token) ? 'token-comment' : /^("|'|`)/.test(token) ? 'token-string' : /^\d/.test(token) ? 'token-number' : /^(const|let|var|function|return|if|else|async|await|class|import|from|export|def|select|where|insert|update|delete|true|false|null)$/i.test(token) ? 'token-keyword' : ''
    return <span className={className} key={index}>{token}</span>
  })}</code></pre>
}
