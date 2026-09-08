import { describe, expect, it } from 'vitest'
import { createSalt, decryptValue, deriveVaultKey, encryptValue } from './vaultCrypto'

describe('vault encryption', () => {
  it('encrypts and decrypts with associated data', async () => {
    const key = await deriveVaultKey('a sufficiently long password', createSalt(), 300_000)
    const encrypted = await encryptValue(key, 'private value', 'user:item')
    expect(encrypted.ciphertext).not.toContain('private value')
    await expect(decryptValue(key, encrypted, 'user:item')).resolves.toBe('private value')
    await expect(decryptValue(key, encrypted, 'other:item')).rejects.toThrow()
  })

  it('uses a unique nonce for each encryption', async () => {
    const key = await deriveVaultKey('a sufficiently long password', createSalt(), 300_000)
    const first = await encryptValue(key, 'same', 'context')
    const second = await encryptValue(key, 'same', 'context')
    expect(first.iv).not.toBe(second.iv)
    expect(first.ciphertext).not.toBe(second.ciphertext)
  })
})
