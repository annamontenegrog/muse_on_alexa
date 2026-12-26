# Restricciones, costos y privacidad

Los límites y precios de abajo son de diciembre de 2026. Confírmalos en las páginas oficiales.

## Cloudflare, gratis o de pago

| Recurso | Uso máximo | Plan gratis |
|---|---|---|
| Peticiones | Unas 17,300 al día si Muse no durmiera nunca | 100,000 al día |
| Escrituras en D1 | Unas 17,300 al día, por el mismo motivo | 100,000 al día |
| Voz | 2,000 caracteres, unas 5,500 neuronas | 10,000 neuronas al día |
| **CPU por petición** | **Se midieron hasta 22 ms en el audio continuo** | **10 ms** |

**El límite de CPU es el punto débil del plan gratis.** Las cuotas alcanzan, pero Cloudflare podría cortar el audio. Este proyecto no se ha confirmado en el plan gratis. Si se corta:

1. Cambia `AUDIO_MODE` a `clips` y publica de nuevo. Reparte la espera en peticiones cortas, pero no suena en el simulador, solo en equipos que avisan cuando un audio está por terminar.
2. Si tampoco funciona, "qué respondió" sigue sirviendo.
3. Workers Paid cuesta 5 USD al mes y quita ese límite. Usa `PLAN: "paid"`.

En Workers Paid, lo que pase de las 10,000 neuronas diarias **se cobra**. El tope solo controla a este Worker: si otros de tu cuenta usan IA, comparten el mismo cupo.

## Muse

- **Se duerme cuando no lo usas** y el hook se detiene con él. En las pruebas siguió despierto entre 5 y 15 minutos. No se puede evitar desde aquí.
- Cada pregunta gasta cupo de tu cuenta. Las revisiones del hook, según Muse, no.
- Puede no estar disponible en tu país o en tu cuenta. Compruébalo antes de empezar.
- Los conectores personalizados y los hooks pueden cambiar.

## Alexa

- La skill es privada. Para publicarla habría que cumplir la certificación de Amazon, y este proyecto no está pensado para eso.
- El nombre necesita dos palabras o más, así que siempre es "mi" más el nombre de tu Muse.
- El idioma de la skill debe ser igual al del Echo, y `LANGUAGE` debe coincidir.
- Si hay música sonando, se detiene al preguntar.
- El chat por texto de la app no abre skills.
- La nueva versión de Alexa podría tratar las skills de otra forma. No se ha comprobado.

## Tiempos y tamaños

| Límite | Valor |
|---|---|
| Espera del audio continuo | 4 minutos con `paid`, 2 con `free` (luego intenta seguir con clips) |
| Respuesta automática | 400 caracteres, con el nombre incluido. "Qué respondió" la lee completa |
| Pregunta | 2,000 caracteres |
| Una pregunta sin atender | Se descarta a las 24 horas |

## Privacidad y seguridad

- **Cualquiera cerca del Echo puede preguntar.** Si Muse tiene acceso a tu correo o agenda, podría leerlos en voz alta.
- El skill le pide a Muse no comprar, enviar, borrar ni publicar desde Alexa. Es una instrucción, no un bloqueo técnico: revisa también los permisos de tus conectores en Muse.
- Las preguntas y respuestas se borran a los 7 días, cuando llega la siguiente pregunta. Se cambia con `RETENTION_DAYS`. Para borrarlas ya:
  ```bash
  npx wrangler d1 execute muse-on-alexa --remote --command "DELETE FROM preguntas"
  ```
- El texto pasa por Amazon, Cloudflare y Meta, según las condiciones de cada uno.
- **`/muse/check` es pública de forma predeterminada.** Quien encuentre la dirección de tu Worker puede saber si hay una pregunta pendiente (no qué dice) o hacer que Muse parezca despierto. Solo se escribe una vez cada 8 segundos. Para cerrarla, pon una tercera clave con `npx wrangler secret put HOOK_KEY` y haz que el hook envíe `Authorization: Bearer <clave>`. Esa clave queda en el script del hook, así que no reutilices otra.
- El límite de peticiones es aproximado y se cuenta por ubicación de Cloudflare. Protege la base de datos, pero las peticiones bloqueadas siguen contando en tu cuota de Workers.
- Nunca subas claves al repositorio. Van con `wrangler secret put`.
