# Subscriptions Seller

A back-office web app for reselling shared streaming subscriptions: provider accounts, the profiles sold from each one, their renewal dates and the people who buy them. The interface is available in Spanish (default) and English.

## Features

- Editable, real-time grid per service, with custom columns and live presence of other users
- Accounts, subscriptions, providers and services management, including bulk account creation
- Expiry tracking and prefilled WhatsApp messages (credentials and renewal reminders)
- Three roles (`admin`, `mantenimiento`, `vendedor`), a change log and user activity tracking

## Stack

Next.js 16 (App Router), React 19, Supabase (Auth, Postgres, Realtime), AG Grid Community, Tailwind CSS 4, TypeScript and Vitest.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a new [Supabase](https://supabase.com) project and run [`scripts/schema.sql`](scripts/schema.sql) in its SQL Editor.

3. In the Supabase Auth settings, **disable public sign-ups**. Any authenticated user can read the stored account credentials.

4. Copy `.env.example` to `.env.local` and fill in your values:

   | Variable | Required | Description |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | yes | Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | yes | Server-only key. Keep it secret |

5. Create the first admin: add a user under Authentication > Users, then run this in the SQL Editor:

   ```sql
   update public.user_profiles set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

6. Start the app and open <http://localhost:3000>:

   ```bash
   npm run dev
   ```

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm test` | Run the tests once |

## Internationalization

Spanish text is the message key, and `src/i18n/en.ts` holds the English version of each one. To add a string, write it in Spanish inside `t('…')` and add its translation to that file; the type check fails if it is missing. The chosen language is stored in a `locale` cookie.

Code comments and database object names are partly in Spanish.
