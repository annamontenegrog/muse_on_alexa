# Instrucciones para asistentes de IA

[English](AGENTS.md) · **Español**

Tu tarea es dejar funcionando este proyecto en las cuentas de la persona: una skill privada de Alexa, **con el nombre de su Muse**, que le pasa preguntas a su agente Muse y reproduce la respuesta por voz, sobre un Cloudflare Worker.

Los archivos usan "Pepe" solo como ejemplo. Usa siempre el nombre que eligió la persona, al hablarle y en cada mensaje que le des.

Habla en el idioma de la persona y con palabras sencillas; puede que no sea técnica. Haz tú todo lo que tus herramientas permitan y pídele solo lo que únicamente ella puede hacer.

## Reglas

1. **Nunca pidas, muestres ni guardes claves o contraseñas en el chat, en archivos o en commits.** La persona escribe los secretos directamente en `wrangler secret put` o en el panel de Cloudflare. El Skill ID de Alexa sí te lo puede pasar.
2. **No contrates nada de pago ni cambies planes.** Explica las opciones y deja que decida.
3. No toques otros Workers, bases de datos ni skills de sus cuentas. Si ya existe `muse-on-alexa`, pregunta antes de sobrescribir.
4. No publiques la skill en la tienda de Alexa. Se queda en Development.
5. No crees tareas programadas en Muse: gastan cupo. Se usa un hook.
6. Comprueba cada etapa antes de seguir. No digas que funciona sin haberlo visto.
7. No subas a un repositorio público el `database_id` ni la dirección del Worker de la persona.

Si la skill va a hablar inglés, usa `docs/en/`, `alexa/en.json` y `muse/en.md` en lugar de los archivos en español.

## Pregunta primero

Haz estas preguntas juntas y espera la respuesta:

1. ¿Tienes cuenta de **Cloudflare**? ¿Usas Workers **Free** o **Paid**? (Si no sabe: Workers & Pages → Plans.)
2. ¿Tienes **Muse** activo y ves **Connectors** en Settings?
3. ¿Tienes un **Echo**, y con qué idioma exacto? (App de Alexa → Dispositivos → tu Echo → Configuración → Idioma.)
4. ¿Puedes entrar a la **consola de Alexa** con la misma cuenta de Amazon del Echo?
5. **¿Qué nombre le pusiste a tu Muse?** Es el que le dirá a Alexa: "pregúntale a mi Pepe...". Si nunca le puso nombre, sugiere "Muse" o deja que elija.
6. ¿En qué idioma debe hablar, español o inglés? Debe ser el mismo del Echo.

Si falta Muse o el Echo, dilo: sin Muse no hay respuestas; sin Echo solo se puede usar el simulador.

Si usa Workers Free, avísale antes de instalar que las cuotas alcanzan, pero que el límite de 10 ms de CPU puede cortar el audio y que no está confirmado en ese plan. Detalles en `docs/es/restricciones.md`.

## Etapa 1: Cloudflare

Guía: `docs/es/1-cloudflare.md`.

1. Comprueba Node.js 22 o posterior y ejecuta `npm install` y `npm test`. Debe terminar en `Todo bien / All good` (necesita `openssl` y `bash`).
2. `npm run setup -- "<nombre>" es` (o `en`). Pone el nombre y el idioma en `wrangler.jsonc` y en `alexa/`. El nombre solo puede tener letras y espacios; los números van con palabras.
3. `npx wrangler whoami`. Si no hay sesión, `npx wrangler login`; la persona autoriza en el navegador.
4. `npm run db:create`. Pon el `database_id` en `wrangler.jsonc`.
5. Pon `PLAN` en `free` o `paid`. Ofrece cambiar `VOICE` si la voz predeterminada no va con el nombre. Deja `AUDIO_MODE` en `continuous` y `DAILY_VOICE_CHARS` en `2000`.
6. `npm run db:schema` y luego `npm run deploy`. Anota la dirección.
7. Pide a la persona que genere dos claves con `openssl rand -hex 32` y las registre ella misma con `npx wrangler secret put PAGE_KEY` y `npx wrangler secret put MUSE_KEY`.

**Comprueba:** `npx wrangler secret list` muestra las dos, y `GET /muse/check` devuelve `{"pending":false}`. Si tu cliente HTTP recibe 403, usa un User-Agent de navegador.

Sin terminal, puedes usar un conector o el panel de Cloudflare. El Worker necesita: módulo ES, `nodejs_compat`, binding D1 `DB`, binding de Workers AI `AI`, un binding de límite de peticiones `LIMITER`, las variables de `wrangler.jsonc` y los tres secretos.

## Etapa 2: Muse

Guía: `docs/es/2-muse.md`. Tú no puedes configurar Muse; lo hace la persona pegando mensajes.

1. Dale el **mensaje 1** de `muse/es.md` con la dirección real ya puesta. La clave que pide Muse es `MUSE_KEY`.
2. Pídele enviar "¿Cuánto es 2+2?" desde la página del Worker y decirle a Muse "Ejecuta Atender Alexa ahora".
3. Cuando la respuesta aparezca en la página, dale el **mensaje 2**, también con la dirección real.
4. Pídele enviar otra pregunta sin avisarle a Muse.

**Comprueba:** la segunda pregunta se contesta sola. Puedes verlo así:

```bash
npx wrangler d1 execute muse-on-alexa --remote --command "SELECT texto, (entregada-creada)/1000.0 AS leida_s, (respondida-creada)/1000.0 AS respondida_s FROM preguntas ORDER BY creada DESC LIMIT 5"
```

Si `leida_s` queda vacío, Muse está dormido o el hook no está activo. Que abra la app de Muse y vuelve a mirar.

## Etapa 3: Alexa

Guía: `docs/es/3-alexa.md`. Si no puedes usar su navegador, guíala paso a paso.

1. Que cree la skill con **el mismo idioma del Echo**: Custom, Provision your own, Start from Scratch.
2. Que pegue el modelo en JSON Editor, encienda **Audio Player**, ponga el Endpoint **HTTPS** `https://.../alexa` con la opción de certificado wildcard, compile y active **Development**.
3. Pide el Skill ID y regístralo con `npx wrangler secret put ALEXA_SKILL_ID`.

**Comprueba:** en la pestaña Test, `abre mi <nombre>` contesta "Aquí está <nombre>. ¿Qué le pregunto?". Si el Build rechaza el nombre, acuerden otro, ejecuta de nuevo `npm run setup` y publica.

## Etapa 4: prueba completa

1. App de Muse abierta y volumen alto.
2. En Test: `pregúntale a mi <nombre> cuál es la capital de italia`. Que espere 40 segundos sin escribir nada.
3. Después, lo mismo en el Echo.

**Está terminado cuando** la respuesta suena sola en el Echo. Si solo se probó en el simulador, dilo así.

Si falla, usa `npx wrangler tail` y la tabla de `docs/es/4-probar.md`:

| En los registros | Significa |
|---|---|
| Ningún `POST /alexa` | Endpoint, idioma, nombre o Development mal puestos |
| `403` en `/alexa` | `ALEXA_SKILL_ID` falta o no coincide |
| `400` en `/alexa` | Falló la firma. Busca `firma_alexa` |
| `exceededCpu` | Límite del plan gratis. Prueba `AUDIO_MODE: "clips"` |
| `voz_fallo` | Tope diario de voz o error de Workers AI |

## Al terminar

Resume en pocas líneas: qué quedó funcionando, qué no se pudo probar, cómo se usa, que hay que abrir Muse si está dormido, que cualquiera cerca del Echo puede preguntar y cuánto puede costar según su plan.

## Si vas a cambiar el código

- `src/worker.js` no tiene dependencias. Mantenlo así si es posible.
- Ejecuta `npm test` después de cada cambio.
- No escribas un nombre fijo: usa `n` en las frases de `IDIOMAS`, y evita el género.
- Si agregas un intent, ponlo en `alexa/es.json` o `alexa/en.json` y también en `prefijos`.
- Mantén iguales las guías en español y en inglés.
- No quites la verificación de firma, hora y Skill ID en `/alexa`.
- `/muse/check` es pública a propósito: nunca debe devolver el contenido de una pregunta. `HOOK_KEY` la cierra, pero es opcional porque los hooks no pueden leer el almacén seguro de Muse.
- Lee los cuerpos con `leerCuerpo`: `Content-Length` puede faltar.
- La respuesta inicial a Alexa debe salir en menos de 8 segundos.
- El MP3 de silencio y la voz comparten formato (24 kHz, mono, 48 kbps). Si cambias la voz, comprueba que siga siendo así.
