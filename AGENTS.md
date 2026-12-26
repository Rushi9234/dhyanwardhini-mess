# Dhyanwardhini Mess: project rules

A mess attendance website for about 50 to 500 students, plus one admin. Phone first, also good on desktop.
Read `docs/SPEC.md` before any task. Open `prototype/index.html` in the browser to see the approved design.

## Stack (do not swap)
- Next.js 16 App Router, TypeScript strict, Tailwind CSS 4, Node 20.9 or newer
- Supabase Postgres through `@supabase/supabase-js`, server only
- `jose` for session cookies, `bcryptjs` for hashes, `zod` for input, `recharts` for charts
- Firebase Cloud Messaging for push (phase 6 only)
- Vitest for unit tests, Playwright for flow tests
- Ask before adding any other library.

## Rules that must never break
1. Never store "present". Present = active students minus absences.
2. Deadlines are decided in Postgres in Asia/Kolkata time (`meal_open`). The browser clock is only for the countdown.
3. All writes to absences go through `set_my_absence` or `admin_set_absence`. Never insert or delete directly.
4. The browser never talks to Supabase. `SUPABASE_SECRET_KEY` is used only in files that start with `import 'server-only'`, and never gets a `NEXT_PUBLIC_` name.
5. The student ID comes from the session cookie, never from the request body or URL.
6. Every admin action and admin page checks the admin session itself. `proxy.ts` may redirect, but it is not the security check.
7. "Delete student" sets `left_date` and raises `session_version`. Never delete the row or reuse an ID.
8. No PIN, password or secret in code, logs, seed files committed to git, or error messages.

## Code habits
- In Next.js 16, `cookies()`, `headers()`, `params` and `searchParams` are async, and `middleware.ts` is now `proxy.ts`.
- Business logic lives in `src/server/`, so the later mobile app can reuse it through route handlers. Server Actions stay thin.
- Validate every input with zod on the server.
- Dates are `YYYY-MM-DD` strings. Never use `toISOString()` to get today's date. Use `src/lib/dates.ts`.
- Every visible string goes through `t()` with keys from `messages/en.json`, `hi.json` and `mr.json`. A new string is added to all three files.
- Reuse the SVG art, colours and layout from the prototype. Do not redesign.
- Buttons at least 44px high, inputs 16px text, visible focus, no sideways scroll at 360px.

## Working style
- Do only the phase asked for. Do not start the next one.
- Before saying a phase is done, run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`, then check the pages in the browser at 360px and 1280px.
- Report what you tested and anything that failed. Do not hide failures or weaken a test to pass.
- Commit after each phase.
