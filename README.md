# Wreckwood

An arcade driving game built with Next.js and Three.js. Smash trees to buy time, clear three goals to open the portals, avoid patrols and beat the bosses.

![Gameplay preview](./Screenshot%202026-01-06%20133558.png)

## How it plays
- A run starts with 60 seconds, which is also the most the clock can hold. Trees add time, patrols take it away, and the run ends at zero.
- Each world has three goals. Then two portals open, one normal and one hard, with the next place visible inside. There are twenty places, each with its own trees and its own way to drive, such as ice, mud or low gravity.
- Every second world ends with one of three bosses. Each world gives up to three stars.
- A run starts in a random world, or in one the player has bought. Worlds and three cars are bought with coins earned in runs.
- Three daily missions, the same for everyone, changing at midnight UTC.
- Keyboard: `WASD` or arrow keys, `Esc` to pause. Touch devices get on-screen buttons.

## Running it
1. `npm install`
2. `npm run dev`, then open `http://localhost:3000`
3. `npm run build` and `npm start` for a production build

Without the settings below the game still works; names, coins and scores then stay in the browser.

Run one test file with `node node_modules/jiti/lib/jiti-cli.mjs tests/arcade.test.ts`.

## Online saving (Supabase)
Put these in `.env.local`, and in the hosting settings for the live site:
```
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon or publishable key>
SUPABASE_SERVICE_ROLE_KEY=<service role or secret key>
```
The last one skips every database rule. Never commit it or give it a `NEXT_PUBLIC_` name.

1. Apply `supabase/migrations/20270101194307_online_progress.sql`.
2. In Supabase, turn on anonymous sign-ins, and add the site's address to the allowed redirect URLs so email links work.
3. Deploy.
4. When the new version is live, run `supabase/after-deploy/close_old_tables.sql`. It closes public writing to the old `users` and `scores` tables and deletes nothing.

### How scores are checked
The simulation moves in fixed steps and gives the same result every time. At the end of a run the browser sends only the keys that were pressed. `app/api/runs` plays the run again and saves its own score, so a made-up score cannot be sent. It cannot tell a skilled player from a program that presses keys well.

- Change `RULES_VERSION` in `lib/game/simulation.ts` whenever a change can alter the result of a run. Browsers on the old version are asked to reload.
- Change `SEASON` in `lib/game/config.ts` to start an empty leaderboard. Older runs are kept.

### Accounts
Players start with an anonymous account tied to their browser. Adding an email lets them open it on another device. The country flag comes from the hosting provider's request headers.

## Where things are
- `lib/game/simulation.ts`: the game itself, without drawing; runs in the browser and on the server
- `lib/game/GameEngine.ts`: drawing, sound and input
- `lib/game/arcade.ts`, `levels.ts`, `missions.ts`, `worldRules.ts`, `tips.ts`: scoring, prices, goals, missions, world rules and hints
- `lib/game/progress.ts`, `submission.ts`: what a run earns, and how runs are sent and replayed
- `lib/online.ts`: sign-in, saving and the queue for runs made offline
- `app/api/`, `lib/server/`: the server side
