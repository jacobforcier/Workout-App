# Kettlebell Family Trainer

A mobile-first web app that lets one household follow kettlebell workouts, get guided through sessions, log results, and track progress.

- **Today** shows the suggested workout from the weekly rotation, your streak, and progression suggestions. You can swap to any other workout.
- **Session player** walks through the warm-up and main work step by step. It has a rest timer, an EMOM interval timer that beeps each minute, and big tap targets for logging reps and weight. It keeps the screen awake while you train.
- **Library** has every workout and exercise with steps, form cues, and common mistakes. You can filter it to kid-safe content.
- **Progress** opens on a **Workout** view (what changed since last time, plus heart rate and time in zones from a `.tcx` file) and a **Strength** view (rep trends per lift, sets by muscle, first vs. latest). **Overview** shows your streak, a calendar heatmap, sessions and swings per week, benchmark trends, and bell history. **Body** has weekly average weight, waist, and body fat, and connects Apple Health. **Strength** also has a pull-up tracker.
- **Family** is where you add and edit athletes, bells, and equipment, and invite the second adult.
- **Food** shows each day's meals against calorie, protein, and fiber targets. You can add from foods you've had, the food list, or recipes, repeat a meal, enter one by hand, and edit, skip, or delete entries. **Week** averages only complete days: finished, with nothing left planned, and at least half the calorie target logged.
- **Kid mode** turns on automatically when a kid profile is active. It uses larger buttons, simpler copy, and only kid-safe content, shows badges, and reminds kids that an adult should supervise.

Stack: Vite, React, TypeScript, Tailwind CSS, Supabase (Postgres, Auth, RLS), Recharts, and React Router (`HashRouter`). It is hosted on GitHub Pages.

## Where data lives

All workout data lives in Supabase. The phone keeps no workout data, no offline cache, and no local copies. If the network is down, the app says so. A finished session stays on screen so you can press **Try saving again** once you're back online.

A workout in progress is saved to Supabase as you go (`session_drafts`, one per athlete), so a reload, a back swipe, or a closed tab doesn't lose it. **Today** offers to resume it. Changes made while offline stay on the open page and are sent when the connection returns; closing the page before then loses them. Time away of more than 10 minutes isn't counted in the workout's length.

Weight can come from Apple Health. A web page can't read Health, so an iPhone Shortcut posts the last week's readings to `sync_body_metrics()` with a personal key (**Progress → Body → Connect Apple Health** shows the steps). The key can only add weight and body fat to its own profile. Numbers typed in the app are never overwritten.

To correct or delete a saved workout, open it in **Progress → Workout** and press **Edit or delete this workout**.

The only thing that may be stored on the device is the Supabase auth session token. See [`PERSIST_SESSION`](#the-persist_session-flag).

Workout and exercise content is versioned in the repo as JSON:

- `src/content/exercises.json`
- `src/content/workouts.json`

To retire a workout, add `"archived": true` to it. It leaves the pickers and moves to **Older workouts** in the Library, but history and links keep working. Don't delete one that has saved sessions.

The home screen icon and name come from `public/manifest.webmanifest`, `public/icons/`, and the tags in `index.html`. Weekly challenges on the leaderboard are hidden with `SHOW_CHALLENGES` in `src/pages/Leaderboard.tsx`.

Each exercise can link to one tutorial video (`videoUrl`, `videoTitle`). The app opens it in YouTube, so a workout in progress stays put. Links were chosen from search results and checked by hand. To change one, edit the exercise's `videoUrl` (a `https://www.youtube.com/watch?v=…` or `https://www.youtube.com/shorts/…` link) and `videoTitle`.

Each exercise except `walk` also has an interactive 3D demo in `public/demo3d/`. It opens over the current screen, so a workout keeps running behind it.

- `moves.js` has each exercise's poses, cues, and common mistakes, keyed by exercise ID.
- `figure.js` is the 3D figure, `app.js` is the page, and `three.min.js` is three.js r160 (MIT license).
- An exercise without a demo must be listed in `NO_DEMO` in `src/content/demos.ts`. `npm test` checks this.

Edit those files and push. `npm test` checks that every referenced exercise exists and that kid-safe workouts only use kid-safe exercises.

---

## 1. Create the Supabase project

1. Sign in at <https://supabase.com> and click **New project**. Pick a name, a database password, and a region.
2. When it's ready, open **Project Settings → API** and copy:
   - the **Project URL**, which becomes `VITE_SUPABASE_URL`
   - the **anon public** key, which becomes `VITE_SUPABASE_ANON_KEY`. This key is public by design. Security comes from Row Level Security.
3. Go to **Authentication → Providers → Email** and make sure Email is enabled. Keep **Confirm email** on. Invites are only claimed by confirmed addresses, so nobody can join your household by signing up with your partner's email.
4. Go to **Authentication → URL Configuration** and set **Site URL** to your GitHub Pages URL, for example `https://<user>.github.io/<repo>/`. Confirmation and password reset emails link there. Add the same URL under **Redirect URLs**.

## 2. Run the migrations

The SQL lives in `supabase/migrations/`:

| File | What it does |
| --- | --- |
| `20260928000000_initial_schema.sql` | Tables, `is_household_member()`, and RLS on every table |
| `20260928000100_household_bootstrap.sql` | `ensure_household()`, which creates the household on first sign-up or claims an invite |
| `20260928000200_lock_down_function_grants.sql` | Removes the default `anon` permission to run these functions |
| `20260928000300_athlete_custom_rotation.sql` | Adds an optional per-athlete weekly plan (`athletes.custom_rotation`) |
| `20261221000000_session_analysis.sql` | Private heart rate and written read per session (`session_analysis`), and `athletes.hr_zones` |
| `20261230000000_session_drafts.sql` | Workouts in progress (`session_drafts`). Run it before deploying the app version that uses it |
| `20261230000100_health_sync.sql` | Weight from Apple Health: `body_sync_keys`, `create_body_sync_key()`, `sync_body_metrics()` |

You can run them in either of two ways.

**Option A: Supabase CLI**

```bash
npm i -g supabase          # or: brew install supabase/tap/supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

**Option B: SQL editor.** Open **SQL Editor** in the dashboard and run each file in order. Paste the contents, then click **Run**.

### How the household gets created

You don't have to seed anything by hand. After someone signs in, the app calls `ensure_household()`:

1. If they already belong to a household, it uses that one.
2. If there is a pending invite for their confirmed email, it adds them to that household as an `adult`.
3. Otherwise it creates a new household, using the name entered at sign-up, and makes them its `owner`.

## 3. Set the GitHub secrets

In the GitHub repo, open **Settings → Secrets and variables → Actions**.

- **Secrets** tab → **New repository secret**:
  - `VITE_SUPABASE_URL`: the project URL
  - `VITE_SUPABASE_ANON_KEY`: the anon key
- **Variables** tab (optional): add `PERSIST_SESSION` = `false` to turn off the saved login. See below.

## 4. Enable GitHub Pages through Actions

1. Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
2. Push to `main`. The `Deploy to GitHub Pages` workflow (`.github/workflows/deploy.yml`) runs the tests, builds the app with your secrets, and publishes `dist/`.
3. The site appears at `https://<user>.github.io/<repo>/`. The app uses `HashRouter` and a relative base path, so deep links like `#/progress` work on Pages without extra configuration.

## 5. First sign-in and inviting the second adult

1. **First adult (owner):** open the site, choose **Create account**, enter an email, a password, and an optional household name, then confirm the email and sign in. The household is created automatically.
2. Open **Family** and add the athletes: yourself, the other adult, and the kids. Kids don't log in. They are profiles an adult logs sessions for.
3. Still on **Family**, go to **Invite the other adult** and enter the second adult's email.
4. **Second adult:** open the site, choose **Create account** with that exact email, leave the household name blank, then confirm the email and sign in. They join your household automatically.

Always send the invite first. If the second adult signs up before being invited, they get their own empty household. To fix that, delete their row from `household_members` and their new household in the Supabase dashboard, then have them sign in again after the invite exists.

## The `PERSIST_SESSION` flag

The flag is defined in `src/config.ts`. It defaults to `true` and can be overridden at build time with `VITE_PERSIST_SESSION`, or with the `PERSIST_SESSION` Actions variable.

| Value | Behavior |
| --- | --- |
| `true` (default) | Supabase keeps **only its auth session token** in browser storage, so you stay signed in between visits. |
| `false` | The client is created with `persistSession: false`. **Nothing at all** is stored on the device, and you sign in each time you open the app. |

The app never uses `localStorage`, `sessionStorage`, or IndexedDB for anything else. Even the selected athlete lives only in memory.

---

## Local development

```bash
cp .env.example .env.local   # fill in your Supabase URL and anon key
npm install
npm run dev                  # http://localhost:5173
npm test                     # unit tests (rotation, streaks, progression, content)
npm run build
```

## How the app works

### Weekly plans (`src/lib/rotation.ts`)

Week 1 starts with the athlete's first logged session. Each calendar week (Mon–Sun) gets one plan:

- **Weeks 1–2, intro (everyone):** Foundation on Mon, Wed, and Fri, and Recovery on the other days.
- **Adults, weeks 3–6, building up:** Mon Joe Rogan · Tue Recovery · Wed Swing EMOM · Thu Recovery · Fri Simple & Sinister · Sat Family circuit · Sun rest. That's four harder days instead of five, with the swing-heavy days never back to back.
- **Adults, week 7 on, full plan:** Mon Joe Rogan · Tue Swing EMOM · Wed Recovery · Thu Joe Rogan · Fri Simple & Sinister · Sat Family circuit · Sun rest or walk.
- **Adults with no pull-up bar and no dip bars:** Joe Rogan (podcast version) replaces the Onnit version. The podcast version is swing-heavy, so their full plan is Mon Rogan (podcast) · Tue Recovery · Wed Family circuit · Thu Rogan (podcast) · Fri Recovery · Sat Simple & Sinister · Sun rest.
- **Kids, from week 3:** only Family circuit, Recovery, and Foundation. Mon Foundation · Tue Recovery · Wed Family · Thu Recovery · Fri Foundation · Sat Family · Sun rest.

Workouts marked `hingeHeavy` in `workouts.json` (Swing EMOM, Simple & Sinister, Joe Rogan podcast version) are never scheduled on consecutive days.

**Own weekly plan:** in **Family → Edit**, turn on **Use my own weekly plan** and pick a workout (or rest) for each day. It replaces the default plan every week, including the intro weeks. Kids can only pick kid-safe workouts.

### What Today suggests (`src/lib/schedule.ts`)

The weekly plan sets what to do this week and in what order. Today suggests the **next workout in that order that hasn't been done yet**, not whatever the calendar day says:

- **Missed Monday?** On Tuesday it suggests Monday's workout. Missed Recovery days are dropped; harder sessions carry over.
- **Swaps count.** A different workout fills the next open slot of the same kind (harder or recovery).
- **Swing-heavy yesterday?** It picks the next easier workout instead, or Recovery.
- **Planned rest day:** it offers a catch-up only if you're behind.
- **Weekly goal:** Today shows harder sessions done out of those planned this week, plus weeks in a row that hit the goal. The week in progress never breaks that streak.
- **Never miss twice:** after a missed harder day, Today suggests a Recovery day so the habit keeps going.

**Finishing early still counts.** Any saved session counts toward the week, streaks, and badges, including one ended with **Finish** before every set was done. Partial sessions can't trigger an increase, but they do feed the step-back check.

### Daily streaks and badges (`src/lib/streak.ts`)

Kids' badges still use a daily streak: consecutive days with a saved session. Recovery counts, and a planned rest day doesn't break the streak. Badges unlock at 3, 7, 14, and 30 days. Progress shows the best daily streak.

### Session player (`src/lib/plan.ts`)

Targets are pre-filled, so one tap logs a step:

- The whole warm-up is one checklist step. It's logged at its targets.
- A circuit round is one step. Tap an exercise to change its numbers, swap it, or see how to do it.
- A per-side set logs both sides with one tap.
- In a sets block, **All N remaining sets done** logs the rest of that exercise at once.

Each exercise shows **Last time**, from the athlete's last session of the same workout. The finish screen lists **new records**: a heavier bell, more reps in a set at the same weight, or a longer hold than ever before.

### Progression (`src/lib/progression.ts`)

A suggestion to progress appears when an athlete hits every target rep for an exercise, circuit, or EMOM, with RPE ≤ 7, in the two most recent sessions of the same workout. The suggestions come in this order:

1. **Add a set or round**, up to the workout's max (for example, Joe Rogan 3 → 5 rounds).
2. **Shorten rest** by 15 s at a time, down to the workout's minimum. The rest actually used is logged per set in `set_logs.rest_sec`.
3. **Move to the next available bell** from the athlete's bells.

It also suggests a **step back**:

- **Two very hard sessions in a row (RPE ≥ 9):** use the next lighter bell, or do one fewer set.
- **Reps short in both of the last two sessions, and the latest felt hard (RPE ≥ 8):** go lighter on that exercise or do one fewer set. Skipped sets don't count as missed reps.

Suggestions show on Today, on the session start screen (with **Apply**), and on the finish screen. They are never forced.

### Schema

The schema follows the spec, with two additions:

- `household_invites`, for the invite flow.
- `set_logs.rest_sec`, for the rest-based progression step.
