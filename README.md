# Doske

Learn everyday Kyrgyz, with the culture built in. Mobile app by Islambek ([@islambek_kyiaz](https://www.instagram.com/islambek_kyiaz)).

Design: [System Design Document](https://claude.ai/artifact/JGbKC21RtTMB8z2hQSPgAo) · Content: [phrase master sheet](https://claude.ai/artifact/DE8u7DGAEoe7mC5sUutGXU) · Diagrams: [Miro board](https://miro.com/app/board/uXjVEPKB558=/)

## What is where

| Folder | What it holds |
| --- | --- |
| `app/` | The Expo (React Native, TypeScript) app |
| `supabase/` | Database migrations, access-rule tests, local config |
| `shared/` | Code used by the app, the server and the scripts: transliteration and pronunciation scoring |
| `content/` | `phrases.csv` (export of the phrase sheet) and the validator |
| `spike/` | The week-1 speech test: runs recordings through ElevenLabs Scribe and measures accuracy |
| `docs/adr/` | Architecture decision records |
| `scripts/` | Helper scripts (database tests) |

## Setup

Needs Node 22 and, for the database tests, a local Postgres (or Docker for the full Supabase stack).

```bash
npm install            # shared, content and spike tools
cd app && npm install  # the app has its own dependencies
```

Secrets go in a `.env` file at the repo root (copy `.env.example`). `.env` is ignored by git; never paste keys anywhere else.

## Everyday commands

```bash
npm test                  # unit tests: transliteration, scoring, validator, speech-test analysis
npm run typecheck         # TypeScript checks for shared, content and spike
npm run content:validate  # check content/phrases.csv before publishing
npm run test:db           # apply migrations to a throwaway Postgres and test every access rule
cd app && npx expo start  # run the app; scan the QR code with Expo Go on your phone
```

CI runs all of these on every push and pull request.

## Updating content

1. Edit phrases in the master sheet.
2. Download it as CSV and save it over `content/phrases.csv`.
3. Run `npm run content:validate` and fix any errors (spelling rules, syllables, duplicate IDs, broken answer links).

## The week-1 speech test

1. Record about 20 phrases from the sheet: at least 5 native speakers and 5 learners. Put the files in `spike/recordings/`.
2. Copy `spike/manifest.example.csv` to `spike/manifest.csv` and list each file with its phrase ID, speaker, `native` or `learner`, and your own label by ear (`good`, `acceptable` or `wrong`). Label before you look at any scores.
3. Put `ELEVENLABS_API_KEY=...` in `.env`.
4. `npm run spike:score`

It prints Scribe's error rate on native speech, how often the app agrees with your ear, and the precision and recall of catching wrong attempts at each score threshold. Recordings, the manifest and results stay on your machine (git ignores them). Ask each speaker's permission before recording.

## Supabase

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push      # applies supabase/migrations to the linked project
```

Anonymous sign-in (guests) and email confirmation are turned on in `supabase/config.jsonc`. For the hosted project, turn on anonymous sign-ins in the Supabase dashboard's Authentication settings too.
