# 2. Muse

Muse needs three pieces. It creates them itself when you paste the messages in [`muse/en.md`](../../muse/en.md):

| Piece | What it does |
|---|---|
| **Alexa Bridge** connector | Lets it read questions and deliver answers to your Worker |
| **Answer Alexa** skill | Tells it how to answer: short, in English, with no purchases or messages sent |
| **Alexa Doorbell** hook | Checks for questions every 5 seconds and wakes the agent only when there is one |

## Steps

1. Open Muse and make sure you can see **Connectors** in Settings.
2. Paste **message 1** with your Worker's address. When it asks for the key, enter `MUSE_KEY` in its secure store, not in the chat.
3. Open your Worker's page, enter `PAGE_KEY` and send "What's 2+2?".
4. Tell Muse: "Run Answer Alexa now". The answer should appear on the page.
5. Paste **message 2** to create the doorbell.
6. Send another question from the page **without telling Muse**. It should answer on its own, usually within 10 to 30 seconds.

## A hook, not a scheduled task

A scheduled task wakes the agent on every run and uses quota even when there are no questions: once a minute is 1,440 runs a day. A hook only runs a script, and the agent isn't woken if there's nothing to do.

Next: [Alexa](3-alexa.md).
