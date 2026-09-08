export function downloadJson(filename: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function downloadText(filename: string, value: string, type = 'text/plain') {
  const blob = new Blob([value], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function formatSnippet(code: string, language: string) {
  const normalized = code.replace(/\r\n/g, '\n').split('\n').map(line => line.replace(/[ \t]+$/g, '')).join('\n').trim()
  if (language === 'json') {
    try { return JSON.stringify(JSON.parse(normalized), null, 2) }
    catch { return normalized }
  }
  return normalized ? `${normalized}\n` : ''
}

export function generatePassword(length = 24) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+=' 
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('')
}

export function passwordStrength(value: string) {
  let score = 0
  if (value.length >= 12) score++
  if (value.length >= 18) score++
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++
  if (/\d/.test(value) && /[^a-zA-Z0-9]/.test(value)) score++
  return { score, label: ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'][score] }
}

export const getAutoLockMinutes = () => Math.max(1, Number(localStorage.getItem('project-x:auto-lock')) || 10)
