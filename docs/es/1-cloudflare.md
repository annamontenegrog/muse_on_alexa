# 1. Cloudflare

Necesitas una cuenta de Cloudflare y Node.js 22 o posterior.

## Publicar el Worker

```bash
git clone https://github.com/annamontenegrog/muse_on_alexa.git
cd muse_on_alexa
npm install
npm run setup -- "Pepe" es   # el nombre de tu Muse, y es o en
npx wrangler login        # abre el navegador para autorizar
npm run db:create          # crea la base de datos y muestra su database_id
```

Pega el `database_id` en `wrangler.jsonc`. Ahí mismo revisa:

| Variable | Valores | Qué hace |
|---|---|---|
| `AGENT_NAME` | texto | El nombre de tu Muse. Lo pone `npm run setup` |
| `LANGUAGE` | `es` o `en` | Idioma en que habla. Lo pone `npm run setup` |
| `VOICE` | una voz, o vacío | Vacío usa `javier` en español y `apollo` en inglés. Hay más voces en [español](https://developers.cloudflare.com/workers-ai/models/aura-2-es/) y en [inglés](https://developers.cloudflare.com/workers-ai/models/aura-2-en/) |
| `PLAN` | `free` o `paid` | Ajusta el ritmo de consultas a tu plan de Workers |
| `AUDIO_MODE` | `continuous` o `clips` | `continuous` es el recomendado. `clips` gasta menos CPU por petición |
| `DAILY_VOICE_CHARS` | número | Caracteres de voz al día. Con 2000 se queda dentro del cupo gratis |
| `RETENTION_DAYS` | número | Días que se guardan las preguntas y respuestas. 7 si no lo cambias |

```bash
npm run db:schema        # crea las tablas
npm run deploy          # publica y muestra la dirección del Worker
```

Guarda la dirección, del tipo `https://muse-on-alexa.TU-SUBDOMINIO.workers.dev`.

## Claves

Inventa dos claves distintas. Ejecuta esto dos veces y guarda los resultados en tu gestor de contraseñas:

```bash
openssl rand -hex 32
```

Regístralas; el comando te pide el valor sin mostrarlo:

```bash
npx wrangler secret put PAGE_KEY   # para la página de prueba
npx wrangler secret put MUSE_KEY     # para el conector de Muse
```

El tercer secreto, `ALEXA_SKILL_ID`, se agrega en el [paso de Alexa](3-alexa.md).

## Comprobar

Abre la dirección del Worker: debe aparecer la página "Muse on Alexa". En `/muse/check` debe responder `{"pending":false}`.

Sigue con [Muse](2-muse.md).
