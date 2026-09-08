# Project X

A private developer workspace with OAuth login, organized Markdown notes, reusable code snippets, a client-encrypted secrets vault, recovery tools, and portable backups backed by Supabase.

## Local development

Use Node.js 22.12+ and pnpm. The system Node 8 installation is too old.

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
# Fill in the project URL and public publishable key (already configured on this machine).
pnpm dev --port 5173 --strictPort
```

Open http://localhost:5173. `pnpm build` checks TypeScript and produces dist; `pnpm lint` checks source.

## Supabase

Project: Project-X (`ivuagwtxwdhbnxfhrztt`), organization manoj010, Mumbai.
Dashboard: https://supabase.com/dashboard/project/ivuagwtxwdhbnxfhrztt

In Authentication > URL Configuration:
- Site URL: `https://project-x-lake-phi.vercel.app`
- Redirect URLs include localhost, 127.0.0.1, and `https://project-x-lake-phi.vercel.app/auth/callback`
- Vercel serves `index.html` for `/auth/callback` through the rewrite in `vercel.json`.

In Authentication > Sign In / Providers, enable Google and GitHub using provider client IDs and client secrets. Provider secrets belong only in the Supabase dashboard, never VITE_ variables.

Both providers use this authorization callback:
`https://ivuagwtxwdhbnxfhrztt.supabase.co/auth/v1/callback`

Google: create a Web application OAuth client in Google Cloud; configure the consent screen, localhost origin, and the callback above. Add test users while the consent app is in testing.
GitHub: create an OAuth App at https://github.com/settings/developers with homepage http://localhost:5173 and the callback above.

References:
- https://supabase.com/docs/guides/auth/social-login/auth-google
- https://supabase.com/docs/guides/auth/social-login/auth-github
- https://supabase.com/docs/guides/auth/redirect-urls

## Verification

After enabling providers, test each sign-in in the same browser that starts the flow, reload to verify session restoration, and sign out. Test cancelled consent and expired callback codes. A direct anonymous visit must show login only.

The browser session controls presentation only; database authorization is enforced by ownership-based RLS.

## Notes

The first workspace feature includes private note creation, editing with autosave, search across titles/content/tags, pinning, word counts, tags, and deletion with confirmation. The `public.notes` table grants Data API access only to `authenticated`, and every operation requires `auth.uid() = user_id` through RLS.

Database migrations applied to the hosted project:

- `20260906132853_create_private_notes`
- `20260906133635_tighten_notes_table_grants`
- `20260907172420_create_private_snippets`
- `20260908165116_create_encrypted_vault`
- `20260908173846_add_archive_to_notes_and_snippets`
- `20260908180006_add_collections_and_self_service_account_deletion`
- `20260908180903_add_atomic_vault_key_rotation`
- `20260908182206_harden_workspace_rpc_security`

Anonymous REST access is denied at the table privilege layer. Snippets use the same private ownership model and add language selection, tags, search, pinning, autosave, and one-click copying.

## Secrets Vault

Vault fields are encrypted in the browser with AES-256-GCM before they reach Supabase. A user-provided master password derives the in-memory encryption key with PBKDF2-SHA-256 and 600,000 iterations. Supabase stores only per-user key-derivation parameters, an encrypted verifier, encrypted item payloads, nonces, timestamps, and ownership IDs. Master passwords and derived keys are never stored, and the vault locks on reload or after 10 minutes of inactivity. There is currently no password recovery or reset path.

## Complete workspace feature set

- Notes: Markdown preview, checklists, collections, tags, pinned/date filters, search, keyboard shortcuts, autosave, archive, and Markdown export.
- Snippets: syntax-highlighted preview, language-aware JSON formatting, extended languages, collections, tags, language/pinned/date filters, duplication, copying, archive, and file export.
- Secrets: client-side AES-256-GCM encryption, password generation and strength feedback, favorites, configurable inactivity lock, atomic master-password rotation, and encrypted backup.
- Archive: combined note/snippet search, type filtering, restore, and confirmed permanent deletion.
- Settings: connection status, complete workspace JSON backup, privacy and terms text, and self-service account deletion.
- Quality: explicit loading/error/offline states plus unit tests for formatting, password tools, and vault cryptography.

Run `pnpm test` for the automated suite. Google OAuth remains in testing mode until the consent screen is submitted to Google for public verification.

## Verified setup — September 6, 2026

- Supabase production Site URL and localhost, 127.0.0.1, and Vercel callback URLs saved.
- GitHub OAuth app: https://github.com/settings/applications/3838357
- Google Cloud project: Project-X (`secret-cipher-507708-c7`), OAuth client Project-X Web.
- Both provider secrets stored only in Supabase; Auth settings endpoint confirms Google and GitHub enabled.
- Google sign-in completed successfully. Session persisted after reload. Logout returned to login and remained logged out after reload.
- GitHub sign-in completed successfully and its session persisted after reload.
- OAuth callbacks clean the authorization code from the browser URL after exchange.
- Google consent app remains in testing mode; public release configuration is still pending.
- Local application: http://127.0.0.1:5173. Source remains in D:\Project-X.
