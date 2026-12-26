# 4. Test and fix problems

The examples use the name Pepe. Say your Muse's name instead.

## Full test

1. Open the Muse app so it's awake.
2. In the console's **Test** tab, type: `ask my pepe what's the capital of italy`
3. Turn up the volume and wait about 40 seconds **without typing anything else**.
4. Repeat the test by talking to your Echo.

| To | Say |
|---|---|
| Ask something | "Alexa, ask my Pepe..." |
| Request something | "Alexa, ask my Pepe to..." |
| Ask in two steps | "Alexa, open my Pepe" |
| Hear the last answer | "Alexa, ask my Pepe what the answer was" |
| Stop it | "Alexa, stop" |

## Problems

| What happens | What to check |
|---|---|
| "There was a problem with the requested skill's response" | `ALEXA_SKILL_ID` is registered and the Endpoint ends in `/alexa` |
| Alexa can't find it | Say "my" before the name. Same Amazon account, same language, Build finished and Test in Development |
| "Pepe is asleep" | Open the Muse app. If that isn't enough, send it "hi" |
| It says "Okay" and never answers | Audio Player is on, then look at `npm run logs` |
| You only hear the answer with "what the answer was" | The audio was cut off. On the free plan, try `AUDIO_MODE: "clips"` |
| You hear "Pepe has answered. To hear it..." | You reached the day's voice cap. It resets at 00:00 UTC |
| Muse gets a 403 error | The connector must send a normal browser User-Agent |
| The app says it can't launch skills through text | That's the app's chat. Use an Echo or the Test tab |

`npm run logs` shows every Alexa request live, along with signature, voice and audio errors. Log messages are in Spanish.
