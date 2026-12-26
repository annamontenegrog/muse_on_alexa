# Arquitectura

```mermaid
flowchart LR
    E[Echo] <-->|Skill privada| A[Alexa]
    A -->|POST /alexa, firmado| W[Cloudflare Worker]
    A -->|GET /audio/live/ID.mp3| W
    W <--> D[(D1)]
    W -->|Texto a voz| V[Workers AI]
    H[Hook: Timbre Alexa] -->|GET /muse/check cada 5 s| W
    H -->|Solo si hay algo| G[Agente Muse]
    G -->|Lee y contesta| W
```

El hook y el agente viven en la máquina virtual de Muse. Siempre es Muse quien llama al Worker, porque no ofrece un webhook de entrada.

## Rutas del Worker

| Ruta | Quién la usa | Protección |
|---|---|---|
| `POST /alexa` | Alexa | Firma de Amazon, hora y `ALEXA_SKILL_ID` |
| `GET /muse/check` | Hook de Muse | Pública, salvo que pongas `HOOK_KEY`. Solo dice si hay algo pendiente |
| `GET /muse/pending` | Muse | `MUSE_KEY` |
| `POST /muse/answers` | Muse | `MUSE_KEY` |
| `GET /audio/...` | Alexa | Dirección con un UUID que no se puede adivinar. El audio en vivo caduca a los 10 minutos |
| `GET /`, `/preguntas` | Tú, para probar | `PAGE_KEY` |

Todas las rutas menos `/alexa` tienen un límite de 120 peticiones por minuto por IP.

## Decisiones

**El nombre de cada quien.** Cada persona le pone nombre a su Muse, así que es una opción (`AGENT_NAME`) y todas las frases se arman con él. En español evitan el género para que sirvan con cualquier nombre.

**Respuesta en dos tiempos.** Alexa corta a los 8 segundos aproximadamente y Muse tarda más. La skill confirma de inmediato y entrega la respuesta después.

**Audio continuo.** Una skill no puede empezar a hablar por su cuenta. Por eso reproduce un MP3 en silencio que el Worker va enviando en tiempo real; cuando Muse contesta, la voz sigue en ese mismo audio. La primera versión encadenaba clips cortos y dependía del aviso `PlaybackNearlyFinished`, que el simulador nunca envía. Ese modo quedó como alternativa: `AUDIO_MODE: "clips"`.

**Hook en vez de tarea programada.** Revisar sin activar al agente no gasta cupo.

**Detección de sueño.** Cada consulta del hook deja una marca de hora. Si pasan 20 segundos sin una, se le avisa a la persona que Muse está dormido.

**Intents por palabra inicial.** `AMAZON.SearchQuery` exige una palabra fija junto al texto libre. Hay un intent para "qué", "cuál", "cómo", etc., y el Worker vuelve a unir la frase.

**El certificado de Amazon.** El Worker lo descarga por HTTPS de una dirección fija de Amazon y revisa su dominio, sus fechas y que cada certificado firme al anterior. No fija el certificado raíz ni revisa las fechas de los intermedios, porque la skill dejaría de funcionar cuando Amazon los cambie. También se revisan la firma, la hora y el Skill ID de cada petición.

**Tope de voz.** Se cuentan los caracteres por día UTC antes de generar cada voz, para no salir del cupo gratis.

## Tablas

| Tabla | Contenido |
|---|---|
| `preguntas` | Texto, horas, respuesta y audio |
| `voz_uso` | Caracteres de voz usados por día |
| `voz_fija` | Avisos grabados una vez por nombre, idioma y voz |
| `estado` | Última señal del hook |
