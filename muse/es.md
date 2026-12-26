# Texto para pegar en Muse

Cambia `https://TU-WORKER.workers.dev` por la dirección de tu Worker en los dos mensajes. No pegues la clave en el chat.

## Mensaje 1: conector y skill

```text
Crea un conector personalizado llamado "Puente Alexa" para esta API:
https://TU-WORKER.workers.dev

Autenticación: encabezado Authorization: Bearer <clave>.
Pídeme la clave con tu almacén seguro de credenciales, no en el chat.
Envía siempre un User-Agent normal de navegador.

Operaciones:
1. GET /muse/pending?wait=25
   Espera hasta 25 segundos y devuelve {"questions":[{"id","text"}]}.
2. POST /muse/answers
   Envía JSON {"id":"...","answer":"..."}.

Crea también un skill llamado "Atender Alexa":
- Consulta las preguntas pendientes y responde cada una con su mismo id.
- Responde en español, en máximo 3 frases, sin enlaces ni formato,
  porque se leerá en voz alta.
- Si la pregunta implica comprar, enviar, borrar o publicar algo, no lo hagas:
  responde que necesito confirmarlo en la app de Muse.

Prueba la lectura de pendientes y dime si funcionó.
```

Cuando pida la clave, escribe `MUSE_KEY`.

## Mensaje 2: el timbre

```text
Crea un hook (script de sondeo, no una tarea programada) llamado "Timbre Alexa":
- Cada 5 segundos consulta, con un User-Agent normal:
  https://TU-WORKER.workers.dev/muse/check
  No necesita clave. Devuelve {"pending":true} o {"pending":false}.
- Si es false o hay un error, termina en silencio sin activar al agente.
- Si es true, despierta al agente para ejecutar "Atender Alexa" una vez.
- No lo despiertes más de una vez cada 45 segundos.

Antes de activarlo, haz una prueba y confírmame:
1. Que las revisiones en silencio no consumen mi cuota.
2. Cuál es el intervalo real.
3. Si no puedes crear hooks, dímelo y no crees una tarea programada.
```
