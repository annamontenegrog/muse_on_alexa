# 2. Muse

Muse necesita tres piezas. Las crea él mismo cuando le pegas los mensajes de [`muse/es.md`](../../muse/es.md):

| Pieza | Qué hace |
|---|---|
| Conector **Puente Alexa** | Le permite leer preguntas y entregar respuestas en tu Worker |
| Skill **Atender Alexa** | Le dice cómo contestar: corto, en español y sin hacer compras ni envíos |
| Hook **Timbre Alexa** | Revisa cada 5 segundos si hay preguntas y despierta al agente solo cuando hay una |

## Pasos

1. Entra a Muse y confirma que ves **Connectors** en Settings.
2. Pega el **mensaje 1** con la dirección de tu Worker. Cuando pida la clave, dale `MUSE_KEY` en su almacén seguro, no en el chat.
3. Abre la página de tu Worker, escribe `PAGE_KEY` y envía "¿Cuánto es 2+2?".
4. Dile a Muse: "Ejecuta Atender Alexa ahora". La respuesta debe aparecer en la página.
5. Pega el **mensaje 2** para crear el timbre.
6. Envía otra pregunta desde la página **sin avisarle a Muse**. Debe contestar solo, normalmente en 10 a 30 segundos.

## Hook, no tarea programada

Una tarea programada activa al agente en cada ejecución y gasta cupo aunque no haya preguntas: una por minuto son 1,440 al día. El hook solo ejecuta un script y no activa al agente si no hay nada.

Sigue con [Alexa](3-alexa.md).
