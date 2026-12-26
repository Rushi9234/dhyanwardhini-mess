# Specification

## 1. Users
- **Student:** logs in with user ID and a 6-digit PIN. Stays logged in for 90 days.
- **Admin:** a logged-in student account opens Settings → Admin login and enters the admin password. The admin session lasts 2 hours.

The prototype uses 4-digit PIN 1234 and password admin123 only as a demo. The real site must not.

## 2. Core rules
| Rule | Detail |
|---|---|
| Default | Everyone is present unless marked absent |
| Lunch deadline | Before 10:30 AM IST, same day |
| Dinner deadline | Before 5:30 PM IST, same day |
| At the exact deadline | Already closed (10:30:00 is too late) |
| Advance leave | Up to 60 days in one request |
| Undo | Allowed until the deadline |
| Range with a passed meal | Skip it, save the rest |
| Closed meal (holiday) | Cannot be marked, left out of counts and averages |
| Admin correction | Allowed any time, stored as `marked_by = 'admin'` |
| New student | Counted from the join date |
| Deleted student | Not counted from `left_date`, older reports unchanged |

## 3. Pages
| Route | Shows |
|---|---|
| `/login` | Kitchen art, user ID, PIN, language |
| `/change-pin` | Forced on first login |
| `/` | Hi name, date, live time, lunch and dinner cards with countdown, next 7 days |
| `/leave` | Date range, meals, list of upcoming absences with cancel |
| `/month` | Calendar with two dots a day, meals present and absent |
| `/settings` | Name, ID, room, change PIN, log out, admin login |
| `/admin` | Counts for a chosen day, absentee chips, tomorrow's count, charts |
| `/admin/mark` | Type IDs or tap the number grid |
| `/admin/members` | Add, search, edit, reset PIN, delete |
| `/admin/menu` | Menu for a date, notify, close a meal |
| `/admin/settings` | Deadlines, admin password |

Phone uses a bottom bar, desktop (900px and wider) uses the top bar.

## 4. Bulk ID input
Accept commas, spaces, new lines and ranges: `13, 1, 2, 3 20-25`.
Remove duplicates. Limit a range to 1000. Show who is selected before saving, and list IDs that were not found. Valid IDs are saved even if some are wrong.

## 5. Charts
All from `daily_counts(from, to)`. Skip rows where `closed` is true.
- Lunch and dinner absentees per day for 7, 14 or 30 days. Tapping a day opens it.
- Average absentees by weekday
- Five most absent students
- CSV download: ID, name, room, lunch, dinner. Prefix cells starting with `=`, `+`, `-` or `@` with an apostrophe.

## 6. Security
- PINs and passwords: bcrypt cost 12.
- Cookies: httpOnly, Secure in production, SameSite=Lax, signed with `SESSION_SECRET`.
- The student cookie holds student ID and `session_version`. The admin cookie holds `admin_session_version`. Check both against the database on every request.
- Lock after 5 failed tries in 15 minutes per key in `login_attempts`. Check before comparing the hash. Clear on success.
- Login errors never say whether the ID exists.
- New PINs are random (`crypto.randomInt`), shown to the admin once, and must be changed on first login.

## 7. Languages
English, Hindi, Marathi. The files in `messages/` use the English text as the key, with `{x}` placeholders. Keys contain dots, so use a small own `t(key, vars)` helper, not next-intl. Save the choice in a cookie and in `students.lang`. Dates use `en-IN`, `hi-IN-u-nu-latn`, `mr-IN-u-nu-latn`. Menus and names appear exactly as typed.

## 8. Design
Colours, spacing and SVG art come from `prototype/index.html`. Leave out its dark demo bar, demo logins and reset button.
Fonts: Baloo 2 for headings, Mukta for text, with Latin and Devanagari subsets through `next/font/google`.

## 9. Folder structure
```
src/
  app/
    (auth)/login/  (auth)/change-pin/
    (student)/page.tsx  leave/  month/  settings/
    admin/page.tsx  mark/  members/  menu/  settings/
    api/v1/            route handlers for the later mobile app
    manifest.ts
  components/
    art/               Kitchen, Pot, Thali, Toran, Suitcase, VegBasket, Logo
    ui/                Button, Card, Dialog, Toast, Segmented
    student/  admin/
  server/              all start with import 'server-only'
    db.ts  session.ts  auth.ts  attendance.ts  members.ts  menu.ts  reports.ts  push.ts
  lib/                 dates.ts  parse-ids.ts  i18n.ts  schemas.ts
  proxy.ts
messages/              en.json  hi.json  mr.json
supabase/migrations/   0001_init.sql
scripts/seed.ts
tests/
```
