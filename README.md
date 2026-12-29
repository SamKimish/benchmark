# Benchmark

Upload Pokémon TCG Live game logs and see where games are won and lost. A replacement for Training Court,
built around one player's ladder games. Lives at benchmark.kimish.co.uk.

- **Upload**: drop exported battle logs (several at once) or paste them. Each log is parsed in the browser for a
  preview, then again on the server before it is saved. The same game is never saved twice.
- **Match log**: every game with deck, opponent deck, 1st/2nd, result, prizes and loss tags, plus matchup and
  loss-reason tables, filterable by deck and version.
- **Game page**: the parsed summary, the raw log, and fixes for deck, opponent deck, result and notes.
- **Decks**: a visual deckbuilder. A gallery of your lists, and an editor with card search, counts, paste from the
  clipboard, and import/export in TCG Live's format. A list starts at v1 and every change saves the next version,
  retiring the one before it, so games keep the list they were played with; **History** shows the cards added and
  removed between versions. The archetype is guessed from the Pokémon in the list against Limitless's deck list
  (`src/lib/limitless-archetypes.json`, rebuilt with `node scripts/build-archetypes.mjs`) and confirmed by you, and
  names an unnamed deck. Card images come from Limitless's CDN (keyed by TCG Live set code and number); the search
  index `public/cards.json` is built from PokemonTCG/pokemon-tcg-data with `node scripts/build-cards.mjs`.

- **Tournaments**: log in-person events (Locals, League Challenge, League Cup, Regionals, Special Event,
  Internationals, Worlds): name, dates, format, venue, the list you played (a saved deck, or paste a new list and it's
  saved to Decks), where you finished, and each round's opponent deck and games (`WLW`, ties, byes and IDs). The
  event page reads like a standings sheet; the list shows your overall match record and matchups across events.
  Needs `supabase/migrations/20261031000000_tournaments.sql`.

Stack: Next.js (App Router) on Vercel, Supabase for Postgres and email sign-in.

## The parser

`src/lib/parser` is a TypeScript port of the earlier Python pipeline (`parse.py` + `build.py`). On the 548 games
exported from Training Court it gives the same stats and loss tags for every game. It works out whose log it is
from the opening hand (TCG Live only lists the exporter's), the result from the last line, and both decks'
archetypes from the Pokémon put into play (`archetype.ts`, seeded from the Training Court labels in
`archetypes.ts`). Logs cut off before the end have no result, and the upload form asks for one.

```sh
npm test
```

## Setup

1. Create a Supabase project and run the files in `supabase/migrations/` in order in its SQL editor
   (or `supabase db push` with the CLI).
2. In Supabase, Authentication > URL configuration: set the Site URL to `https://benchmark.kimish.co.uk` and add
   `https://benchmark.kimish.co.uk/auth/callback` and `http://localhost:3000/auth/callback` as redirect URLs.
3. Copy `.env.example` to `.env.local` and fill it in.
4. `npm install && npm run dev`.

### Invite-only sign-up

New accounts need an invite code, made in Settings > Invites by an admin (the first account made is the first
admin; add more with `insert into public.admins values ('<user id>')`). `/signup?invite=...` sends a sign-in link
with the code in the new account's metadata, and the `hook_require_invite` database function checks and uses it
up before Supabase makes the account. That covers every way of signing up, including direct calls to the Auth API.
To switch it on:

1. Authentication > Auth Hooks: add a **Before User Created** hook, type Postgres, function `public.hook_require_invite`.
2. Only then, Authentication > Sign In / Providers: turn **Allow new users to sign up** on.

Existing accounts aren't affected: the hook only runs when an account is made, and `/login` never makes one.

### Email

Sign-in emails go through Resend, not Supabase's built-in sender (which only allows a few emails an hour).
In Supabase, Authentication > Emails > SMTP Settings: host `smtp.resend.com`, port `465`, username `resend`,
password a Resend API key with sending access to `kimish.co.uk`, sender `BenchMark <login@kimish.co.uk>`.
Then raise the email rate limit under Authentication > Rate Limits.

### Rate limits

Sign-in and sign-up are limited per IP and per email (hashed), and saving games per user, by the
`public.rate_limit` database function. Limits for signed-out visitors need `RATE_LIMIT_SECRET` in the
environment (from `select value from private.app_secrets where name = 'rate_limit'`); without it they're skipped.
The limits themselves are in `src/lib/rate-limit.ts`.

### Deploying

Import the repo in Vercel, add the same environment variables (not the service role key), then add the domain
`benchmark.kimish.co.uk` under the project's Domains and create the `CNAME benchmark -> cname.vercel-dns.com`
record it asks for at your DNS provider.

### Importing Training Court games

Drop a JSON export of Training Court's `logs` rows (an array with `log`, `created_at`, `archetype`,
`opp_archetype`, `result`, `decklist_id`) on the upload page. Games keep Training Court's hand-set result and
opponent deck, and are filed under decks made from the export's own labels (`tcDeckPlan` in
`src/lib/training-court.ts`): one deck per Limitless archetype, one version per Training Court decklist, created
when missing. Sam's own export keeps his hand-made deck names from `src/lib/training-court-decks.json`.
`scripts/import-training-court.ts` imports Sam's export from the command line with the service role key.

### Game plans

Loss tags such as "Slow start" and "Line KO'd early" need to know each deck's main attackers and the Basics
behind them. `src/lib/parser/plan.ts` works these out for any deck: hand-tuned overrides for the most played
decks, else the Pokémon that took most of the deck's prizes in its saved games, else the Pokémon the archetype is
named after. The lines behind the attackers come from the card data (`src/lib/parser/evolves-from.json`,
refreshed weekly with the rest of the card data).
