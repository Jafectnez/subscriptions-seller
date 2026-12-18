# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
npm run dev        # Start dev server (localhost:3000)
npm run build      # Production build
npm run lint       # ESLint
npm run test       # Run tests once (vitest run)
npm run test:watch # Watch mode (vitest)
```

Run a single test file:
```bash
npx vitest run src/lib/dates.test.ts
```

## Architecture

### Stack
- **Next.js 16.2.3** with React 19 — App Router. See AGENTS.md: this version may differ from training data.
- **Supabase** — auth, Postgres DB, Realtime (postgres_changes + presence)
- **AG Grid Community v35** — main subscriptions grid
- **Tailwind CSS v4**, TypeScript, Vitest

### Route layout

```
/login                         public
/change-password               forced on first login
/dashboard                     auth-guarded (layout.tsx does server redirect)
/dashboard/[service]           per-service subscriptions grid
/dashboard/clientes|cuentas|servicios|proveedores|cambios
/admin                         admin-only (layout.tsx rejects non-admin)
/admin/cambios|usuarios|usuarios/actividad
```

Auth is enforced in two places: `src/proxy.ts` (the middleware file — Next.js 16 uses `proxy.ts` instead of `middleware.ts`) and each layout's server-side `supabase.auth.getUser()` redirect. Layouts also redirect to `/change-password` when `must_change_password` is set.

### Supabase clients — use the right one

| File | When to use |
|------|-------------|
| `lib/supabase/client.ts` | Client components (`'use client'`) |
| `lib/supabase/server.ts` | Server Components and Route Handlers |
| `lib/supabase/admin.ts` | Route Handlers only — bypasses RLS via service role |

Never use the admin client in client components or Server Components.

### Database model

Core tables: `services`, `providers`, `accounts`, `subscriptions`  
Key view: **`subscriptions_view`** — flattened JOIN of all four, returns `SubscriptionRow` (see `types/database.ts`). Always read this view instead of joining manually.  
Supporting tables: `user_profiles`, `service_columns`, `subscription_change_log`, `activity_log`

Subscriptions have a `metadata` JSONB column for per-service dynamic fields. The schema for those fields is in `service_columns`.

### SubscriptionsGrid — the core component

`src/components/grid/SubscriptionsGrid.tsx` is the main interactive UI. Key behaviors:

- **Row colors** — deterministic per `account.email` via `hashString()` from `lib/strings.ts`. Bad accounts (`is_bad`) render dark red with strikethrough.
- **Dynamic columns** — fetched from `service_columns`; rendered with `colId: meta__<key>`, read/write `subscriptions.metadata[key]`.
- **Realtime** — subscribes to postgres_changes on `subscriptions` and `accounts`; on any change does a full refetch of `subscriptions_view`.
- **Presence** — Supabase Realtime presence channel `presence:grid-{serviceName}`. Tracks focused cell per user. `ServicePresenceAvatars` component receives updates via a `grid-presence-update` CustomEvent on `window`.
- **Edit flow** — sensitive fields (`email`, `email_key`, `phone`, `pin`) require `ConfirmDialog` before saving. `password` saves directly. Required fields revert if set to empty.
- **Change log** — every cell edit, row delete, account delete, and `is_bad` toggle calls the inline `logChange()` function that inserts directly into `subscription_change_log`.

### Utility libraries

- `lib/dates.ts` — `formatDate`, `formatDateTime`, `todayISO`, `calcDays`, `daysStyle` (AG Grid cell style), `daysCell` (Tailwind label). No configured timezone: the server runs in UTC and the browser shows local time. Server-rendered markup must use `<LocalDateTime>` or `useHydrated()` for anything that depends on it.
- `lib/logChange.ts` — `logChanges()` batch helper for use outside SubscriptionsGrid (e.g., expiry views).
- `lib/strings.ts` — `hashString`, `validatePhone`
- `lib/presenceColors.ts` — `hashUserId()` assigns a stable color per user id using golden-angle hue rotation
- `lib/phone.ts` — country dialing codes, `splitPhone` / `joinPhone` (used by `components/PhoneInput.tsx`)
- `lib/csv.ts` — RFC 4180 CSV escaping

WhatsApp messages are built in the components and opened as `api.whatsapp.com/send` links; there is no server-side sender.

### i18n

Spanish (default) and English, without a library. UI strings are written in Spanish as `t('…')` keys; `src/i18n/en.ts` is typed, so a missing translation is a type error. Client components use `useT()` (`@/i18n/client`), Server Components `await getT()` (`@/i18n/server`).
Values stored in the database (change-log field labels, service names, roles) are **not** translated when written, only when displayed.

### User roles

Defined in `types/database.ts` as `UserRole = 'admin' | 'mantenimiento' | 'vendedor'`. Role gates:
- Grid edit permissions (create/delete account) — `admin` only
- Admin panel — `admin` only (enforced in `app/admin/layout.tsx`)
- Change log visibility — `admin` sees all; others see only their own entries

### Testing conventions

Vitest with `globals: true`, `environment: 'node'`, `@` aliased to `src/`.  
Server Component tests mock `@/lib/supabase/server` and `next/navigation` (redirect/notFound throw to allow `rejects.toThrow` assertions). See `src/app/dashboard/[service]/page.test.ts` for the pattern.

### Environment variables

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY      # server-only, admin client
```
