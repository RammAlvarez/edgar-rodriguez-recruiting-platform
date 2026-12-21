# Guided demo (Playwright)

The user stories of [docs/DEMO_HISTORIAS_DE_USUARIO.md](../docs/DEMO_HISTORIAS_DE_USUARIO.md) (Reclutamiento only, D101) as
Playwright tests that a presenter runs step by step in Playwright's UI mode, with captions in Spanish and a «Continuar ▶»
pause. The presenter's script is [GUIA_DEL_PRESENTADOR.md](GUIA_DEL_PRESENTADOR.md).

## Quick start

```bash
npm run demo:env        # start the demo environment (first time: builds, migrates, seeds, saves snapshot «base»)
npm run demo:prepare    # run every section fast and save its snapshot (A…E, fin); ends restored to «A»
npm run demo:ui         # Playwright UI mode: run the stories one by one
npm run demo:stop       # stop everything (the data stays for the next demo:env)
npm run demo:stories-pdf  # docs/DEMO_HISTORIAS_DE_USUARIO.md → .pdf (A4; `-- --png <file>` also saves it as one image)
```

The stories document is written in Markdown (`docs/DEMO_HISTORIAS_DE_USUARIO.md`); after editing it, run
`npm run demo:stories-pdf` if you need the PDF (git ignores it). The script needs no demo stack: it prints with Playwright's Chromium, or
with the demo's Chrome when that one is not installed.

Its screenshots are in `docs/demo-historias/` (fictitious demo data). A file name ending in `-celular` prints as a phone and one ending
in `-recorte` as a small dialog; the rest print wide.

## The environment

Its own stack, apart from the normal local one (`npm run db:up`, `npm run api`…). A demo never writes to the development
database.

| Piece | Port | Notes |
|---|---|---|
| Postgres | 5444 | the repo's `db/docker-compose.yml` under the project name `recruiting-demo` |
| MinIO | 9010 (console 9011) | same compose project |
| Auth emulator | 9299 (hub 4420, logging 4520) | project `demo-reclutamiento`, no UI |
| API | 5090 | built into `demo/.state/api-build` (its own bin/obj, apart from `npm run api`'s watch) |
| Administración | 4320 | `ng build` into `demo/.state/dist`, served by `demo/lib/static-server.mjs` |
| Candidatos | 4321 | |
| Clientes | 4322 | |
| Presenter's Chrome (CDP) | 9333 | Google Chrome with its own profile in `demo/.state/chrome-profile` |

Every port can be moved with an environment variable: `DEMO_DB_PORT`, `DEMO_S3_PORT`, `DEMO_S3_CONSOLE_PORT`,
`DEMO_AUTH_PORT`, `DEMO_AUTH_HUB_PORT`, `DEMO_AUTH_LOGGING_PORT`, `DEMO_API_PORT`, `DEMO_ADMIN_PORT`,
`DEMO_CANDIDATES_PORT`, `DEMO_CLIENTS_PORT`, `DEMO_CDP_PORT` (`demo/lib/config.mjs`). `DEMO_CHROME` points at another
Chrome or Chromium.

`demo:env` rebuilds the API or the apps only when their sources changed since the last demo build. `demo:env -- --fresh`
starts over: an empty database, no accounts, no documents, no snapshots.

Logs: `demo/.state/api.log`, `auth.log`, `apps.log`.

## Data

All invented (`demo/scripts/seed.mjs`, `demo/stories/datos.ts`, `demo/fixtures/`): HEB is the client of the PDF's script,
with an invented razón social and RFC. Every account the demo creates with a password uses `demo-reclutamiento`
(`DEMO_PASSWORD` in `demo/lib/api.mjs`); they exist only in the demo's auth emulator.

| Who | Email | |
|---|---|---|
| Presenter, «Administrador Demo» | `demo@demo.test` | Reclutamiento, Reportes de reclutamiento and Usuarios; turns on the verificación en dos pasos in HU-A1 |
| Owner | `edgar@demo.test` | used only by setup steps (through the API) |
| Mónica Soto, recruiter | `monica.soto@demo.test` | invited in HU-A5 with her celular, defines her password on «Define tu contraseña» in HU-R1 |
| Gabriela Villarreal, HEB | `gabriela.villarreal@demo.test` | portal user from HU-A4 |
| Juan Pérez, Ana López | `juan.perez@demo.test`, `ana.lopez@demo.test` | candidates; Juan authorises sharing his data in HU-C1, Ana never signs in (the client sees her initials) |
| Pedro Sánchez | `pedro.sanchez@demo.test` | third HEB candidate, prepared in section D with the aviso accepted and sharing authorised; the client answers «No me interesa» (HU-K6) and «Cerrar a los demás» closes him (HU-A10) |
| Carla Reyes | `carla.reyes@demo.test` | Administradora without Reportes de reclutamiento (HU-A10) |
| Laura Treviño, recruiter | `laura.trevino@demo.test` | background data of the seed; Ana's second application (HU-R8) is hers; deactivated with handover to Mónica in HU-A14 |

No email leaves the machine: the API writes each one to its log, and the stories show it in a «Correo» window. The
candidates' and clients' sign-in links come from the auth emulator. A staff invitation's password link is the
emulator's bare page; the demo sets the password out of sight and says so («Preparado para la demo»).

## Sections and snapshots

| Section | File | Stories |
|---|---|---|
| A | `stories/A-administrador.demo.ts` | HU-A1, A11 (Inicio), A2 → A7 |
| B | `stories/B-reclutador.demo.ts` | HU-R1, A8, R3, R4, R5, R2 («Mi día») |
| C | `stories/C-candidato.demo.ts` | HU-C1 → C4 (phone window) |
| D | `stories/D-documentos-y-cliente.demo.ts` | HU-R6, K1, K2, K3 (before Apto), R8 (Apto), K3 (from Apto), K6, K4, R7 |
| E | `stories/E-cierre.demo.ts` | HU-R8 (contratar), R10 (¿Se presentó?), K5, A10, A13 (aviso de privacidad), R9, A12, A9, A14 |

A snapshot named after a section is the state **before** it: `npm run demo:restore -- C` leaves everything ready to present
section C. Snapshots hold the database (a template copy in the demo Postgres), the auth emulator's accounts, the documents
in MinIO and the verificación en dos pasos key HU-A1 created. Restoring takes about 5 s and restarts the API and the
emulator.

```bash
npm run demo:snapshot -- <name>   # save the current state
npm run demo:restore -- <name>    # put one back
npm run demo:restore -- --list    # list them
npm run demo:prepare -- C         # re-prepare from snapshot C onwards (after changing section C)
```

## Running

| Command | What |
|---|---|
| `npm run demo:ui` | UI mode with `DEMO_PAUSE=1` and `DEMO_STEP_MS=600` |
| `npm run demo:run -- B` | section B from its snapshot, no UI, fast; restores your working snapshot afterwards (`--keep` stays) |
| `npm run demo:run -- B -g "HU-R4"` | one story, from the section's snapshot |
| `npm run demo:run` | the whole demo from snapshot A |

Environment variables of the stories (`stories/demo.ts`):

| Variable | Effect |
|---|---|
| `DEMO_PAUSE=1` | each step waits for «Continuar ▶» on its caption |
| `DEMO_AUTOCONTINUE=1` | Playwright clicks «Continuar» itself, at its place (fails if anything covers it) |
| `DEMO_STEP_MS=<ms>` | wait before each click, navigation and move to a field, with an orange outline on the target |
| `DEMO_SLOWMO=<ms>` | Playwright slowMo (0 when `DEMO_STEP_MS` is set, unless given; 150 otherwise) |
| `DEMO_TYPE_MS=<ms>` | delay between typed keys (35 by default) |
| `DEMO_PREPARE=1` | demo:prepare: no pauses, no delays |

## Rules for stories

- One story = one test named `"<ID> · <title>"`; files by section, in demo order.
- Use the helpers of `stories/demo.ts` (`paso`, `click`, `fill`, `opcion`, `marcar`, `pestana`, `navega`, `menu`,
  `arrastrar`, `escribe`), never a raw `.click()` or `goto`, so captions, delays and outlines apply everywhere.
- Setup a story needs but does not demonstrate goes through the API inside `preparado(...)`, whose caption says so.
- Each story continues where the previous one left: `presentador(page)` closes open dialogs and only navigates when needed;
  role windows (`stories/roles.ts`) sign in silently when a run starts there.
- No hidden fixed waits; check what may not exist with `count()` / `isVisible()`.
- The caption lives in a closed shadow root, so `getByText` never matches it.
- Only logins that are part of a story appear (HU-A1, R1, C1, K1).
- Lists that open on «Activas» (Mis vacantes, Mis candidatos, PLAN D142) hide Cubierta vacantes and Contratado
  candidates: switch the filter to «Todos» / «Todas» before looking for them.
- `pega(field, text)` puts a long text in at once (a paste, e.g. the aviso de privacidad in HU-A13); `fill` types it.

## Limits

- The verificación en dos pasos refuses a code twice in the same 30-second window: right after HU-A1 the next sign-in may
  wait up to 30 s for a new code (only in fast runs; at demo pace there is always time).
- The emulator does not keep emailed links in a snapshot: starting section B from its snapshot resends Mónica's invitation
  (shown as a prepared step).
- «¿Se presentó?» (HU-R10) shows on the profile from the fecha de ingreso itself, so the story hires with today's date;
  «Mi día» and the bell ask from the next day, which the demo only mentions.
- HU-A13 publishes version 2 of the client aviso: a rerun of section E from its snapshot starts again from version 1.
- `demo:stop -- --browser` closes only the presenter's Chrome; the stack keeps running.
