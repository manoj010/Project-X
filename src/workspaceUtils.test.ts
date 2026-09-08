import { describe, expect, it } from 'vitest'
import { formatSnippet, generatePassword, passwordStrength } from './workspaceUtils'

describe('workspace utilities', () => {
  it('formats valid JSON and preserves invalid JSON', () => {
    expect(formatSnippet('{"ok":true}', 'json')).toBe('{\n  "ok": true\n}')
    expect(formatSnippet('{oops}', 'json')).toBe('{oops}')
  })

  it('normalizes source whitespace', () => {
    expect(formatSnippet('const x = 1   \r\n', 'typescript')).toBe('const x = 1\n')
  })

  it('generates strong passwords without ambiguous characters', () => {
    const password = generatePassword(32)
    expect(password).toHaveLength(32)
    expect(password).not.toMatch(/[Ol01]/)
    expect(passwordStrength(password).score).toBeGreaterThanOrEqual(2)
  })

  it('scores mixed long passwords higher', () => {
    expect(passwordStrength('short').score).toBeLessThan(passwordStrength('Longer!Password2026').score)
  })
})
