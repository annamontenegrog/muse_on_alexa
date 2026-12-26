# 1. Cloudflare

You need a Cloudflare account and Node.js 22 or later.

## Deploy the Worker

```bash
git clone https://github.com/annamontenegrog/muse_on_alexa.git
cd muse_on_alexa
npm install
npm run setup -- "Pepe" en   # your Muse's name, and en or es
npx wrangler login        # opens the browser to authorize
npm run db:create         # creates the database and prints its database_id
```

Paste the `database_id` into `wrangler.jsonc`. While you're there, check:

| Variable | Values | What it does |
|---|---|---|
| `AGENT_NAME` | text | Your Muse's name. `npm run setup` sets it |
| `LANGUAGE` | `en` or `es` | The language it speaks. `npm run setup` sets it |
| `VOICE` | a voice, or empty | Empty uses `apollo` in English and `javier` in Spanish. Other voices are listed for [English](https://developers.cloudflare.com/workers-ai/models/aura-2-en/) and [Spanish](https://developers.cloudflare.com/workers-ai/models/aura-2-es/) |
| `PLAN` | `free` or `paid` | Matches the polling pace to your Workers plan |
| `AUDIO_MODE` | `continuous` or `clips` | `continuous` is recommended. `clips` uses less CPU per request |
| `DAILY_VOICE_CHARS` | number | Voice characters per day. 2000 stays within the free quota |
| `RETENTION_DAYS` | number | Days that questions and answers are kept. 7 by default |

```bash
npm run db:schema         # creates the tables
npm run deploy            # deploys and prints the Worker's address
```

Save the address. It looks like `https://muse-on-alexa.YOUR-SUBDOMAIN.workers.dev`.

## Keys

Make up two different keys. Run this twice and save the results in your password manager:

```bash
openssl rand -hex 32
```

Register them. The command asks for the value without showing it:

```bash
npx wrangler secret put PAGE_KEY   # for the test page
npx wrangler secret put MUSE_KEY   # for the Muse connector
```

The third secret, `ALEXA_SKILL_ID`, is added in the [Alexa step](3-alexa.md).

## Check

Open the Worker's address: you should see the "Muse on Alexa" page. `/muse/check` should return `{"pending":false}`.

Next: [Muse](2-muse.md).
