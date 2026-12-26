# Architecture

```mermaid
flowchart LR
    E[Echo] <-->|Private skill| A[Alexa]
    A -->|POST /alexa, signed| W[Cloudflare Worker]
    A -->|GET /audio/live/ID.mp3| W
    W <--> D[(D1)]
    W -->|Text to speech| V[Workers AI]
    H[Hook: Alexa Doorbell] -->|GET /muse/check every 5 s| W
    H -->|Only if there's something| G[Muse agent]
    G -->|Reads and answers| W
```

The hook and the agent live in Muse's virtual machine. Muse always calls the Worker, never the other way round, because Muse has no incoming webhook.

## Worker routes

| Route | Used by | Protection |
|---|---|---|
| `POST /alexa` | Alexa | Amazon signature, timestamp and `ALEXA_SKILL_ID` |
| `GET /muse/check` | Muse hook | Public unless you set `HOOK_KEY`. Only says whether something is pending |
| `GET /muse/pending` | Muse | `MUSE_KEY` |
| `POST /muse/answers` | Muse | `MUSE_KEY` |
| `GET /audio/...` | Alexa | Address with a UUID that can't be guessed. Live audio expires after 10 minutes |
| `GET /`, `/questions` | You, for testing | `PAGE_KEY` |

Every route except `/alexa` is limited to 120 requests per minute per IP.

## Decisions

**The person's own name.** Everyone names their Muse, so the name is a setting (`AGENT_NAME`) and every phrase is built from it. In Spanish the phrases avoid gender, so they fit any name.

**Two-step reply.** Alexa cuts off at about 8 seconds and Muse takes longer. The skill confirms right away and delivers the answer later.

**Continuous audio.** A skill can't start talking on its own. So it plays a silent MP3 that the Worker sends in real time, and when Muse answers, the voice continues in that same audio. The first version chained short clips and relied on the `PlaybackNearlyFinished` event, which the simulator never sends. That mode is still available: `AUDIO_MODE: "clips"`.

**A hook instead of a scheduled task.** Checking without waking the agent uses no quota.

**Sleep detection.** Each hook check leaves a timestamp. If 20 seconds pass without one, the person is told Muse is asleep.

**One intent per opening word.** `AMAZON.SearchQuery` requires a fixed word next to the free text. There's one intent each for "what", "who", "how" and so on, and the Worker puts the sentence back together.

**Amazon's certificate.** The Worker downloads it over HTTPS from a fixed Amazon address and checks its domain, its dates and that each certificate signs the previous one. It doesn't pin the root certificate or check the intermediates' dates, because the skill would stop working whenever Amazon rotated them. The request's signature, timestamp and Skill ID are checked too.

**Voice cap.** Characters are counted per UTC day before each voice is generated, to stay within the free quota.

## Tables

| Table | Contents |
|---|---|
| `preguntas` | Questions: text, times, answer and audio |
| `voz_uso` | Voice characters used per day |
| `voz_fija` | Notices recorded once per name, language and voice |
| `estado` | The hook's last signal |
