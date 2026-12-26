# Text to paste into Muse

Replace `https://YOUR-WORKER.workers.dev` with your Worker's address in both messages. Don't paste the key into the chat.

## Message 1: connector and skill

```text
Create a custom connector called "Alexa Bridge" for this API:
https://YOUR-WORKER.workers.dev

Authentication: header Authorization: Bearer <key>.
Ask me for the key through your secure credential store, not in the chat.
Always send a normal browser User-Agent.

Operations:
1. GET /muse/pending?wait=25
   Waits up to 25 seconds and returns {"questions":[{"id","text"}]}.
2. POST /muse/answers
   Sends JSON {"id":"...","answer":"..."}.

Also create a skill called "Answer Alexa":
- Get the pending questions and answer each one with its own id.
- Answer in English, in at most 3 sentences, with no links or formatting,
  because it will be read out loud.
- If the question involves buying, sending, deleting or publishing something,
  don't do it: answer that I need to confirm it in the Muse app.

Test reading the pending questions and tell me if it worked.
```

When it asks for the key, enter `MUSE_KEY`.

## Message 2: the doorbell

```text
Create a hook (a polling script, not a scheduled task) called "Alexa Doorbell":
- Every 5 seconds, request this with a normal User-Agent:
  https://YOUR-WORKER.workers.dev/muse/check
  It needs no key. It returns {"pending":true} or {"pending":false}.
- If it's false or there's an error, end silently without waking the agent.
- If it's true, wake the agent to run "Answer Alexa" once.
- Don't wake it more than once every 45 seconds.

Before turning it on, test it and confirm:
1. That silent checks don't use my quota.
2. What the real interval is.
3. If you can't create hooks, tell me and don't create a scheduled task.
```
