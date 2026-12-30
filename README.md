# Project X

A private developer workspace with OAuth login, organized Markdown notes, recovery tools, and portable backups backed by Supabase.

## Local development

Use Node.js 22.12+ and pnpm (the version is pinned in `package.json`).

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
# Fill in the project URL and public publishable key.
pnpm dev --port 5173 --strictPort
```

Open http://localhost:5173. Before pushing, run `pnpm lint`, `pnpm test`, and `pnpm build`; GitHub Actions runs the same checks and a production dependency audit.

Vercel builds the app and applies the security headers in `vercel.json`. If the Supabase project moves to a custom domain, add it to `connect-src` there.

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

## Features

- Notes: Markdown editor and preview, checklists, collections, tags, date filters, search, keyboard shortcuts, and Markdown export.
- Pinned: a sidebar view of starred notes; new notes created there are pinned.
- Archive: search, restore, and confirmed permanent deletion.
- Settings (in the account menu at the bottom left): connection status, JSON backup, privacy and terms, and account deletion.

## Saving

Every changed note is autosaved, and failed saves are retried. Offline edits are kept in the open tab and saved on reconnect; the browser warns before the tab is closed with unsaved changes. They are not stored on disk. If a note was changed, archived, or deleted elsewhere, the app asks which version to keep instead of overwriting it.

## Database

The `public.notes` table is limited to `authenticated`, and row-level security requires `auth.uid() = user_id`. Migrations are in `supabase/migrations`. The two `create_private_notes` / `tighten_notes_table_grants` files were reconstructed from the application code; compare them with the hosted schema before relying on them to rebuild production.

`20261230000000_drop_snippets_and_vault` removes the tables of the retired snippets and vault features and **permanently deletes their data**. It has not been applied to the hosted project.

Google OAuth remains in testing mode until the consent screen is submitted to Google for verification.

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
