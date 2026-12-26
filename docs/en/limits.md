# Limits, costs and privacy

The limits and prices below are from December 2026. Check the official pages.

## Cloudflare, free or paid

| Resource | Maximum use | Free plan |
|---|---|---|
| Requests | About 17,300 a day if Muse never slept | 100,000 a day |
| D1 writes | About 17,300 a day, for the same reason | 100,000 a day |
| Voice | 2,000 characters, about 5,500 neurons | 10,000 neurons a day |
| **CPU per request** | **Up to 22 ms measured in the continuous audio** | **10 ms** |

**The CPU limit is the free plan's weak point.** The quotas are enough, but Cloudflare could cut the audio off. This project hasn't been confirmed on the free plan. If the audio is cut:

1. Change `AUDIO_MODE` to `clips` and deploy again. It splits the wait into short requests, but it doesn't play in the simulator, only on devices that report when an audio is about to end.
2. If that doesn't work either, "what the answer was" still does.
3. Workers Paid costs 5 USD a month and removes that limit. Use `PLAN: "paid"`.

On Workers Paid, anything over 10,000 neurons a day **is billed**. The cap only controls this Worker: if others in your account use AI, they share the same quota.

## Muse

- **It falls asleep when you don't use it,** and the hook stops with it. In testing it stayed awake for 5 to 15 minutes. This can't be avoided from here.
- Each question uses your account's quota. According to Muse, the hook's checks don't.
- It may not be available in your country or account. Check before you start.
- Custom connectors and hooks may change.

## Alexa

- The skill is private. Publishing it would require Amazon's certification, and this project isn't meant for that.
- The name needs two or more words, so it's always "my" plus your Muse's name.
- The skill's language must match the Echo's, and so must `LANGUAGE`.
- If music is playing, it stops when you ask.
- The app's text chat doesn't launch skills.
- The new version of Alexa may treat skills differently. This hasn't been checked.

## Times and sizes

| Limit | Value |
|---|---|
| Continuous audio wait | 4 minutes with `paid`, 2 with `free` (then it tries to continue with clips) |
| Automatic answer | 400 characters, including the name. "What the answer was" reads it in full |
| Question | 2,000 characters |
| An unanswered question | Dropped after 24 hours |

## Privacy and security

- **Anyone near the Echo can ask.** If Muse has access to your email or calendar, it could read them out loud.
- The skill tells Muse not to buy, send, delete or publish from Alexa. That's an instruction, not a technical block: also review your connectors' permissions in Muse.
- Questions and answers are deleted after 7 days, when the next question comes in. Change it with `RETENTION_DAYS`. To delete them now:
  ```bash
  npx wrangler d1 execute muse-on-alexa --remote --command "DELETE FROM preguntas"
  ```
- The text passes through Amazon, Cloudflare and Meta, under each one's terms.
- **`/muse/check` is public by default.** Someone who finds your Worker's address can see whether a question is pending (not what it says) or make it look like Muse is awake. Writes are capped at one every 8 seconds. To close it, set a third key with `npx wrangler secret put HOOK_KEY` and have the hook send `Authorization: Bearer <key>`. The key stays in the hook's script, so don't reuse another one.
- The request limit is approximate and works per Cloudflare location. It protects the database, but blocked requests still count towards your Workers quota.
- Never commit keys to the repository. Use `wrangler secret put`.
