# 4. Probar y resolver problemas

Los ejemplos usan el nombre Pepe. Di el de tu Muse.

## Prueba completa

1. Abre la app de Muse para que esté despierto.
2. En la pestaña **Test** de la consola, escribe: `pregúntale a mi pepe cuál es la capital de italia`
3. Sube el volumen y espera unos 40 segundos **sin escribir nada más**.
4. Repite la prueba hablándole a tu Echo.

| Para | Di |
|---|---|
| Preguntar | "Alexa, pregúntale a mi Pepe..." |
| Pedir algo | "Alexa, pídele a mi Pepe que..." |
| Preguntar en dos pasos | "Alexa, abre mi Pepe" |
| Oír la última respuesta | "Alexa, pregúntale a mi Pepe qué respondió" |
| Callarlo | "Alexa, para" |

## Problemas

| Qué pasa | Qué revisar |
|---|---|
| "Hubo un problema con la respuesta de la skill" | Que `ALEXA_SKILL_ID` esté registrado y que el Endpoint termine en `/alexa` |
| Alexa no lo encuentra | Di "mi" antes del nombre. Misma cuenta de Amazon, mismo idioma, Build terminado y Test en Development |
| "Pepe está durmiendo" | Abre la app de Muse. Si no basta, escríbele "hola" |
| Dice "Listo" y nunca contesta | Audio Player encendido, y mira `npm run logs` |
| La respuesta solo se oye con "qué respondió" | El audio se cortó. En el plan gratis, prueba `AUDIO_MODE: "clips"` |
| Suena "Pepe ya respondió. Para escuchar la respuesta..." | Llegaste al tope de voz del día. Se reinicia a las 00:00 UTC |
| Muse recibe error 403 | El conector debe enviar un User-Agent normal de navegador |
| La app dice que no puede abrir skills por texto | Es el chat de la app. Usa un Echo o la pestaña Test |

`npm run logs` muestra en vivo cada petición de Alexa y los errores de firma, voz y audio.
