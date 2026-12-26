# 3. Alexa

Open the [Alexa console](https://developer.amazon.com/alexa/console/ask) **with the same Amazon account as your Echo**. It shouldn't ask you for any payment.

## Create the skill

1. **Check your Echo's language** in the Alexa app: Devices → your Echo → Settings → Language. The skill must use exactly the same one.
2. **Create Skill**
   - Name: your Muse's name
   - Language: your Echo's, for example **English (US)**
   - Type: **Other → Custom**
   - Hosting: **Provision your own**
   - Template: **Start from Scratch**
3. **Interaction Model → JSON Editor**: delete what's there, paste [`alexa/en.json`](../../alexa/en.json) and save.
4. **Interfaces**: turn on **Audio Player** and save. Without it, the answer can't play on its own.
5. **Endpoint**: choose **HTTPS**, even if Lambda says "Recommended".
   - Default Region: `https://YOUR-WORKER.workers.dev/alexa`
   - Certificate: the option that mentions **sub-domain** and **wildcard certificate**
   - Save.
6. **Build**: build the model and wait until it succeeds.
7. **Test**: change **Off** to **Development**.

## Authorize the skill in the Worker

Copy the **Skill ID** (`amzn1.ask.skill...`). It's in the skill list, under **Copy Skill ID**, and usually in the page's address. It isn't secret, but it's stored like the keys:

```bash
npx wrangler secret put ALEXA_SKILL_ID
```

Until you do this, the Worker rejects everything that comes from Alexa.

## On the Echo

There's nothing to install. Skills in Development show up on every Echo on the same account.

## The name

Alexa listens for `my` plus your Muse's name, because Amazon asks for **two or more words**: "pepe" alone was rejected in Spanish, "mi pepe" works. If yours is hard for Alexa to understand, or the Build rejects it, try a simpler one.

To change it later:

1. `npm run setup -- "New name" en` and `npm run deploy`
2. Paste `alexa/en.json` into JSON Editor again and **Build**

## Use it in Spanish

Run `npm run setup -- "Pepe" es`, use [`alexa/es.json`](../../alexa/es.json) and [`muse/es.md`](../../muse/es.md), and create the skill in your Echo's Spanish. The Worker speaks one language at a time.

Next: [Test](4-test.md).
