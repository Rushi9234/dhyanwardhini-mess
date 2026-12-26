# Dhyanwardhini Mess

Mess attendance web application for 50–1,000+ students and one admin. Mobile-first, with desktop top navigation, light & dark theme, and English, Hindi, and Marathi support.

## Stack
- **Next.js 16** (App Router, TypeScript strict) + **Tailwind CSS 4**
- **Supabase Postgres** (`@supabase/supabase-js`, server-only)
- **jose** (signed `httpOnly` session cookies), **bcryptjs** (cost 12), **zod**, **recharts**, **Vitest**

## Quick Start (Local / Demo Mode)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set a random `SESSION_SECRET`:
   ```bash
   cp .env.example .env.local
   openssl rand -base64 48
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
   Without `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, the app runs in **Demo Mode** with 50 sample students so you can test all student and admin flows immediately. Open `/login` to set the initial demo student PIN and admin password.

## Production Setup (Supabase + Vercel Free Tier)

1. **Supabase**:
   - Create a free Supabase project.
   - Open **SQL Editor** and run the entire contents of `supabase/migrations/0001_init.sql`.
   - From **Settings → API Keys**, copy the Project URL and Secret Key (`sb_secret_...`).
2. **Environment Variables** (in `.env.local` locally or **Vercel Project Settings → Environment Variables**):
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY`
   - `SESSION_SECRET` (`openssl rand -base64 48`)
3. **Seed initial admin + 20 sample students**:
   ```bash
   npx tsx --env-file=.env.local scripts/seed.ts
   ```
4. **Deploy to Vercel**:
   - Push this repository to GitHub and import it in Vercel (free Hobby tier).
   - Add the 3 environment variables above and deploy.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

## Resetting the Admin Password

If the admin password is lost, generate a new bcrypt hash (cost 12) and update `public.settings` in Supabase SQL Editor (also increment `admin_session_version` to log out existing admin sessions):

```sql
update public.settings
set admin_password_hash = '<bcrypt-hash>',
    admin_session_version = admin_session_version + 1
where id = true;
```
