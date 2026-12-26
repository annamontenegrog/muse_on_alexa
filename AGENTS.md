# Instructions for AI assistants

**English** · [Español](AGENTS.es.md)

Your job is to get this project working in the person's own accounts: a private Alexa skill, **named after their Muse**, that passes questions to their Muse agent and plays the answer by voice, running on a Cloudflare Worker.

The files use "Pepe" only as an example. Always use the person's own name when you talk to them and in every message you give them.

Speak the person's language and keep it simple; they may not be technical. Do everything your tools allow, and ask only for what only they can do.

If the person speaks Spanish, follow `AGENTS.es.md` instead. If the skill will speak Spanish, use `docs/es/`, `alexa/es.json` and `muse/es.md` in place of the English files.

## Rules

1. **Never ask for, show or store keys or passwords in the chat, in files or in commits.** The person types secrets directly into `wrangler secret put` or the Cloudflare dashboard. They can give you the Alexa Skill ID.
2. **Don't buy anything or change plans.** Explain the options and let them decide.
3. Don't touch other Workers, databases or skills in their accounts. If `muse-on-alexa` already exists, ask before overwriting it.
4. Don't publish the skill in the Alexa store. It stays in Development.
5. Don't create scheduled tasks in Muse: they use quota. Use a hook.
6. Check each stage before moving on. Don't say it works unless you've seen it work.
7. Don't push the person's `database_id` or Worker address to a public repository.

## Ask first

Ask these together and wait for the answers:

1. Do you have a **Cloudflare** account? Is it Workers **Free** or **Paid**? (If unsure: Workers & Pages → Plans.)
2. Is **Muse** active, and can you see **Connectors** in Settings?
3. Do you have an **Echo**, and what is its exact language? (Alexa app → Devices → your Echo → Settings → Language.)
4. Can you open the **Alexa console** with the same Amazon account as the Echo?
5. **What did you name your Muse?** That's the name they'll say to Alexa: "ask my Pepe...". If they never named it, suggest "Muse" or let them choose.
6. Should it speak English or Spanish? It must match the Echo.

If Muse or the Echo is missing, say so: without Muse there are no answers; without an Echo only the simulator can be used.

If they're on Workers Free, tell them before installing that the quotas are enough, but the 10 ms CPU limit may cut the audio off, and that it isn't confirmed on that plan. Details in `docs/en/limits.md`.

## Stage 1: Cloudflare

Guide: `docs/en/1-cloudflare.md`.

1. Check for Node.js 22 or later, then run `npm install` and `npm test`. It should end with `Todo bien / All good` (needs `openssl` and `bash`).
2. `npm run setup -- "<name>" en` (or `es`). It sets the name and language in `wrangler.jsonc` and `alexa/`. Names can only have letters and spaces; spell out numbers.
3. `npx wrangler whoami`. If there's no session, `npx wrangler login`; the person authorizes in the browser.
4. `npm run db:create`. Put the `database_id` in `wrangler.jsonc`.
5. Set `PLAN` to `free` or `paid`. Offer to change `VOICE` if the default doesn't suit the name. Leave `AUDIO_MODE` as `continuous` and `DAILY_VOICE_CHARS` as `2000`.
6. `npm run db:schema`, then `npm run deploy`. Note the address.
7. Ask the person to generate two keys with `openssl rand -hex 32` and register them themselves with `npx wrangler secret put PAGE_KEY` and `npx wrangler secret put MUSE_KEY`.

**Check:** `npx wrangler secret list` shows both, and `GET /muse/check` returns `{"pending":false}`. If your HTTP client gets a 403, use a browser User-Agent.

Without a terminal, you can use a connector or the Cloudflare dashboard. The Worker needs: ES module, `nodejs_compat`, D1 binding `DB`, Workers AI binding `AI`, a rate limit binding `LIMITER`, the variables in `wrangler.jsonc` and the three secrets.

## Stage 2: Muse

Guide: `docs/en/2-muse.md`. You can't configure Muse; the person does it by pasting messages.

1. Give them **message 1** from `muse/en.md` with the real address filled in. The key Muse asks for is `MUSE_KEY`.
2. Ask them to send "What's 2+2?" from the Worker's page and tell Muse "Run Answer Alexa now".
3. When the answer appears on the page, give them **message 2**, also with the real address.
4. Ask them to send another question without telling Muse.

**Check:** the second question is answered on its own. You can see it with:

```bash
npx wrangler d1 execute muse-on-alexa --remote --command "SELECT texto, (entregada-creada)/1000.0 AS read_s, (respondida-creada)/1000.0 AS answered_s FROM preguntas ORDER BY creada DESC LIMIT 5"
```

If `read_s` stays empty, Muse is asleep or the hook isn't active. Have them open the Muse app, then look again.

## Stage 3: Alexa

Guide: `docs/en/3-alexa.md`. If you can't use their browser, guide them step by step.

1. They create the skill in **the same language as the Echo**: Custom, Provision your own, Start from Scratch.
2. They paste the model into JSON Editor, turn on **Audio Player**, set the **HTTPS** Endpoint to `https://.../alexa` with the wildcard certificate option, build, and turn on **Development**.
3. Ask for the Skill ID and register it with `npx wrangler secret put ALEXA_SKILL_ID`.

**Check:** in the Test tab, `open my <name>` answers "<name> is here. What should I ask?". If the Build rejects the name, agree on another one, run `npm run setup` again and deploy.

## Stage 4: full test

1. Muse app open and volume up.
2. In Test: `ask my <name> what's the capital of italy`. They wait 40 seconds without typing anything.
3. Then the same on the Echo.

**It's finished when** the answer plays on its own on the Echo. If it was only tested in the simulator, say so.

If it fails, use `npx wrangler tail` and the table in `docs/en/4-test.md`:

| In the logs | Means |
|---|---|
| No `POST /alexa` | Wrong Endpoint, language, name or Development setting |
| `403` on `/alexa` | `ALEXA_SKILL_ID` is missing or doesn't match |
| `400` on `/alexa` | The signature failed. Look for `firma_alexa` |
| `exceededCpu` | Free plan limit. Try `AUDIO_MODE: "clips"` |
| `voz_fallo` | Daily voice cap or a Workers AI error |

## When you finish

Sum up in a few lines: what works, what couldn't be tested, how to use it, that they need to open Muse if it's asleep, that anyone near the Echo can ask, and what it could cost on their plan.

## If you change the code

- `src/worker.js` has no dependencies. Keep it that way if you can.
- Run `npm test` after every change.
- Don't hard-code a name: use `n` in the phrases under `IDIOMAS`, and avoid gender.
- If you add an intent, put it in `alexa/es.json` or `alexa/en.json` and also in `prefijos`.
- Keep the English and Spanish guides in step.
- Don't remove the signature, timestamp and Skill ID checks on `/alexa`.
- `/muse/check` is public on purpose: it must never return a question's content. `HOOK_KEY` closes it, but it's optional because hooks can't read Muse's secure store.
- Read request bodies with `leerCuerpo`: `Content-Length` can be missing.
- The first reply to Alexa must go out in under 8 seconds.
- The silent MP3 and the voice share a format (24 kHz, mono, 48 kbps). If you change the voice, check that this still holds.
