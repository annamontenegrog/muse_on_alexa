# Muse on Alexa

**Habla con tu Muse desde Alexa.**

[English](README.md) · **Español**

Le preguntas algo a Alexa, la pregunta llega a **tu** agente [Muse](https://muse.ai) y la respuesta vuelve sola por voz. **Se llama como tú hayas llamado a tu Muse.** Habla español o inglés y funciona sobre Cloudflare Workers, sin VPS ni Raspberry Pi.

Si a tu Muse le pusiste "Pepe", suena así:

> **Tú:** "Alexa, pregúntale a mi Pepe cuál es la capital de Colombia"
>
> **Alexa:** "Listo, ya le pregunté a Pepe."
>
> *(unos 15 a 40 segundos)*
>
> **Pepe:** "Pepe dice: La capital de Colombia es Bogotá."

## Elige el nombre

```bash
npm run setup -- "Pepe" es
```

Ese comando pone el nombre y el idioma en todos los archivos. Después dirás "Alexa, pregúntale a **mi Pepe**...". Las guías usan Pepe como ejemplo: cámbialo por el tuyo al leerlas. Si no pones ninguno, se llama Muse.

## Qué necesitas

| Cuenta | Para qué | Costo |
|---|---|---|
| [Cloudflare](https://dash.cloudflare.com/sign-up) | Worker, base de datos D1 y voz (Workers AI) | Tiene plan gratis. [Lee el límite de CPU](docs/es/restricciones.md#cloudflare-gratis-o-de-pago) |
| [Amazon Developer](https://developer.amazon.com/alexa/console/ask) | Crear una skill privada | Gratis |
| [Muse](https://muse.ai) | El agente que contesta | Usa el cupo de tu cuenta |

También necesitas un Echo con la misma cuenta de Amazon, y Node.js 22 o posterior para publicar.

## Instalación

**Con un asistente de IA (lo más fácil).** Abre este repositorio en Claude Code, Cursor, Codex u otro asistente y dile:

> Lee AGENTS.es.md e instala este proyecto. Pregúntame lo que falte.

**A mano,** en este orden:

1. [Cloudflare](docs/es/1-cloudflare.md): base de datos, claves y Worker
2. [Muse](docs/es/2-muse.md): conector, skill y hook
3. [Alexa](docs/es/3-alexa.md): crear la skill y conectarla
4. [Probar](docs/es/4-probar.md): comprobar cada parte y resolver problemas

## Cómo funciona

```mermaid
sequenceDiagram
    actor U as Tú
    participant A as Alexa
    participant W as Cloudflare Worker
    participant M as Muse
    U->>A: Pregúntale a mi Pepe...
    A->>W: Pregunta firmada por Amazon
    W-->>A: "Listo, ya le pregunté" + audio continuo
    loop Cada 5 s, sin gastar cupo
        M->>W: ¿Hay algo pendiente?
    end
    M->>W: Lee la pregunta y envía la respuesta
    W-->>A: La respuesta hablada, en el mismo audio
    A-->>U: "Pepe dice: ..."
```

El detalle y las decisiones de diseño están en [docs/es/arquitectura.md](docs/es/arquitectura.md).

## Antes de instalarlo

- **Muse se duerme.** Si llevas un rato sin usarlo, te pide abrir la app de Muse. La pregunta queda guardada.
- **No es instantáneo.** Alexa da 8 segundos para responder y Muse tarda más; por eso la respuesta llega después.
- **Cualquiera cerca de tu Echo puede preguntar,** y la respuesta se oye en voz alta.
- **Es para uso personal,** con la skill en modo Development. No está hecho para publicarse en la tienda de Alexa.

Todas las limitaciones, costos y riesgos: [docs/es/restricciones.md](docs/es/restricciones.md).

## Estado

Probado de punta a punta en el simulador de Alexa con Spanish (US) y Workers Paid. El plan gratis, el inglés y las otras variantes de español están preparados y pasan las pruebas simuladas, pero nadie los ha confirmado en Alexa todavía. Si lo pruebas, cuéntalo en un issue.

## Contenido

| Ruta | Qué es |
|---|---|
| `AGENTS.es.md` | Instrucciones de instalación para asistentes de IA ([en inglés](AGENTS.md)) |
| `src/worker.js` | Todo el Worker, sin dependencias. Los textos de cada idioma están en `IDIOMAS` |
| `scripts/setup.mjs` | Pone el nombre de tu Muse y el idioma |
| `schema.sql` | Tablas de la base de datos |
| `alexa/es.json`, `alexa/en.json` | Modelo para pegar en la consola de Alexa |
| `muse/es.md`, `muse/en.md` | Texto para pegar en Muse |
| `test/test.mjs` | Simula a Alexa y a Muse: `npm test` |

## Licencia

[MIT](LICENSE). Proyecto independiente, sin relación con Amazon, Meta ni Cloudflare. Alexa, Muse y Cloudflare son marcas de sus dueños.
