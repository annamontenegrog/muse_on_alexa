# Muse on Alexa

**Just talk to Muse on Alexa.**

**English** · [Español](README.es.md)

Ask Alexa a question, it goes to **your own** [Muse](https://muse.ai) agent, and the answer comes back by voice on its own. **Call it whatever you named your Muse.** It speaks English or Spanish and runs on Cloudflare Workers, with no VPS or Raspberry Pi.

If you named your Muse "Pepe", it sounds like this:

> **You:** "Alexa, ask my Pepe what's the capital of Italy"
>
> **Alexa:** "Okay, I asked Pepe."
>
> *(about 15 to 40 seconds)*
>
> **Pepe:** "Pepe says: The capital of Italy is Rome."

## Pick the name

```bash
npm run setup -- "Pepe" en
```

That one command sets the name and language everywhere. You'll then say "Alexa, ask **my Pepe**...". The guides use Pepe as the example: read your own name instead. If you never set one, it's called Muse.

## What you need

| Account | What for | Cost |
|---|---|---|
| [Cloudflare](https://dash.cloudflare.com/sign-up) | Worker, D1 database and voice (Workers AI) | Has a free plan. [Read about the CPU limit](docs/en/limits.md#cloudflare-free-or-paid) |
| [Amazon Developer](https://developer.amazon.com/alexa/console/ask) | Creating a private skill | Free |
| [Muse](https://muse.ai) | The agent that answers | Uses your account's quota |

You also need an Echo on the same Amazon account, and Node.js 22 or later to deploy.

## Setup

**With an AI assistant (easiest).** Open this repository in Claude Code, Cursor, Codex or another assistant and say:

> Read AGENTS.md and set up this project. Ask me for anything that's missing.

**By hand,** in this order:

1. [Cloudflare](docs/en/1-cloudflare.md): database, keys and Worker
2. [Muse](docs/en/2-muse.md): connector, skill and hook
3. [Alexa](docs/en/3-alexa.md): create the skill and connect it
4. [Test](docs/en/4-test.md): check each part and fix problems

## How it works

```mermaid
sequenceDiagram
    actor U as You
    participant A as Alexa
    participant W as Cloudflare Worker
    participant M as Muse
    U->>A: Ask my Pepe...
    A->>W: Question, signed by Amazon
    W-->>A: "Okay, I asked Pepe" + continuous audio
    loop Every 5 s, without using quota
        M->>W: Anything pending?
    end
    M->>W: Reads the question, sends the answer
    W-->>A: The spoken answer, in the same audio
    A-->>U: "Pepe says: ..."
```

Details and design decisions are in [docs/en/architecture.md](docs/en/architecture.md).

## Before you install it

- **Muse falls asleep.** If you haven't used it for a while, you're asked to open the Muse app. Your question is kept.
- **It isn't instant.** Alexa allows 8 seconds for a reply and Muse takes longer, so the answer arrives later.
- **Anyone near your Echo can ask,** and the answer is read out loud.
- **It's for personal use,** with the skill in Development mode. It isn't meant for the Alexa store.

All limits, costs and risks: [docs/en/limits.md](docs/en/limits.md).

## Status

Tested end to end in the Alexa simulator with Spanish (US) and Workers Paid. The free plan, English and other Spanish variants are ready and pass the simulated tests, but nobody has confirmed them on Alexa yet. If you try one, please open an issue.

## What's inside

| Path | What it is |
|---|---|
| `AGENTS.md` | Setup instructions for AI assistants ([in Spanish](AGENTS.es.md)) |
| `src/worker.js` | The whole Worker, no dependencies. Each language's phrases are in `IDIOMAS`. Comments are in Spanish |
| `scripts/setup.mjs` | Sets your Muse's name and the language |
| `schema.sql` | Database tables |
| `alexa/en.json`, `alexa/es.json` | Model to paste into the Alexa console |
| `muse/en.md`, `muse/es.md` | Text to paste into Muse |
| `test/test.mjs` | Simulates Alexa and Muse: `npm test` |

## License

[MIT](LICENSE). Independent project, not affiliated with Amazon, Meta or Cloudflare. Alexa, Muse and Cloudflare are trademarks of their owners.
