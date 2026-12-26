# 3. Alexa

Entra a la [consola de Alexa](https://developer.amazon.com/alexa/console/ask) **con la misma cuenta de Amazon de tu Echo**. No debería pedirte ningún pago.

## Crear la skill

1. **Mira el idioma de tu Echo** en la app de Alexa: Dispositivos → tu Echo → Configuración → Idioma. La skill debe tener exactamente el mismo.
2. **Create Skill**
   - Nombre: el de tu Muse
   - Idioma: el de tu Echo, por ejemplo **Spanish (US)**, **Spanish (MX)** o **Spanish (ES)**
   - Tipo: **Other → Custom**
   - Hosting: **Provision your own**
   - Plantilla: **Start from Scratch**
3. **Interaction Model → JSON Editor**: borra lo que haya, pega [`alexa/es.json`](../../alexa/es.json) y guarda.
4. **Interfaces**: enciende **Audio Player** y guarda. Sin esto, la respuesta no puede sonar sola.
5. **Endpoint**: elige **HTTPS**, aunque Lambda diga "Recommended".
   - Default Region: `https://TU-WORKER.workers.dev/alexa`
   - Certificado: la opción que menciona **sub-domain** y **wildcard certificate**
   - Guarda.
6. **Build**: compila y espera a que termine bien.
7. **Test**: cambia **Off** por **Development**.

## Autorizar la skill en el Worker

Copia el **Skill ID** (`amzn1.ask.skill...`). Está en la lista de skills, en **Copy Skill ID**, y normalmente en la dirección de la página. No es secreto, pero se guarda igual que las claves:

```bash
npx wrangler secret put ALEXA_SKILL_ID
```

Hasta que lo hagas, el Worker rechaza todo lo que venga de Alexa.

## En el Echo

No hay que instalar nada. Las skills en Development aparecen en los Echo de la misma cuenta.

## El nombre

Alexa escucha `mi` más el nombre de tu Muse, porque Amazon pide **dos palabras o más**: "pepe" solo fue rechazado, "mi pepe" funciona. Si a Alexa le cuesta entender el tuyo, o el Build lo rechaza, prueba uno más sencillo.

Para cambiarlo después:

1. `npm run setup -- "Nombre nuevo" es` y `npm run deploy`
2. Pega otra vez `alexa/es.json` en JSON Editor y pulsa **Build**

## Usarlo en inglés

Ejecuta `npm run setup -- "Pepe" en`, usa [`alexa/en.json`](../../alexa/en.json) y [`muse/en.md`](../../muse/en.md), y crea la skill en el inglés de tu Echo. El Worker habla un idioma a la vez.

Sigue con [Probar](4-probar.md).
