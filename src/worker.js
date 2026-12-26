// Muse on Alexa: puente entre Alexa y tu agente Muse
//
// Configuración en Cloudflare (Settings del Worker):
//   Binding D1  -> nombre de variable: DB
//   Secret      -> PAGE_KEY   (para hacer preguntas desde la página de prueba)
//   Secret      -> MUSE_KEY  (para que Muse lea preguntas y entregue respuestas)
//   Secret      -> ALEXA_SKILL_ID (el Worker solo acepta peticiones de esa skill)
//   Binding AI  -> AI (convierte las respuestas en voz)
//   Secret opcional -> HOOK_KEY (cierra /muse/check)
//   Binding LIMITER -> límite de peticiones por IP
// Opcionales (wrangler.jsonc): AGENT_NAME, LANGUAGE, VOICE, PLAN, AUDIO_MODE, DAILY_VOICE_CHARS y RETENTION_DAYS.
// Guías: docs/es y docs/en. Los comentarios están en español.

import { X509Certificate } from "node:crypto";

const MAX_TEXTO = 2000;
const MAX_RESPUESTA = 8000;
const MAX_CUERPO = 40000;
const REINTENTO_MS = 10 * 60 * 1000; // si Muse no responde en 10 min, se le vuelve a entregar
const VIVO_CADUCA_MS = 10 * 60 * 1000; // el audio de una pregunta solo se puede pedir en los primeros 10 minutos
const CADUCA_MS = 24 * 60 * 60 * 1000; // no se entregan preguntas de hace más de un día

export default {
  async fetch(request, env, ctx) {
    try {
      return await manejar(request, env, ctx);
    } catch (e) {
      if (e instanceof ErrorHttp) return json({ error: e.message }, e.status);
      console.error(JSON.stringify({ evento: "error", detalle: String(e) }));
      return json({ error: "Error interno. Revisa los logs del Worker." }, 500);
    }
  },
};

async function manejar(request, env, ctx) {
  const url = new URL(request.url);
  const ruta = `${request.method} ${url.pathname}`;

  // Límite por IP. Alexa no pasa por aquí: sus peticiones van firmadas.
  if (env.LIMITER && ruta !== "POST /alexa") {
    const { success } = await env.LIMITER.limit({ key: request.headers.get("cf-connecting-ip") ?? "sin-ip" });
    if (!success) throw new ErrorHttp(429, "Demasiadas peticiones. Espera un minuto.");
  }

  if (ruta === "GET /") {
    const nonce = crypto.randomUUID();
    return new Response(PAGINA.replace("<script>", `<script nonce="${nonce}">`).replace("<style>", `<style nonce="${nonce}">`), {
      headers: {
        "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        "x-content-type-options": "nosniff",
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-frame-options": "DENY",
        "referrer-policy": "no-referrer",
      },
    });
  }

  if (!env.DB || !env.PAGE_KEY || !env.MUSE_KEY) {
    throw new ErrorHttp(500, "Falta configurar DB, PAGE_KEY o MUSE_KEY en el Worker.");
  }

  // --- Lado de Alexa ---
  if (ruta === "POST /alexa") return json(await atenderAlexa(request, env, url.origin));
  const vivo = url.pathname.match(/^\/audio\/live\/([0-9a-f-]{36})\.mp3$/);
  if (request.method === "GET" && vivo) {
    const p = await env.DB.prepare("SELECT 1 FROM preguntas WHERE id = ? AND creada > ?")
      .bind(vivo[1], Date.now() - VIVO_CADUCA_MS)
      .first();
    if (!p) throw new ErrorHttp(404, "Ese audio ya no está disponible.");
    return audioContinuo(env, vivo[1], url.searchParams.has("told"));
  }
  if (ruta === "GET /audio/wait.mp3") return mp3(silencio());
  const fija = url.pathname.match(/^\/audio\/(ready|asleep)\.mp3$/);
  if (request.method === "GET" && fija) return mp3(await obtenerFija(env, fija[1]));
  const voz = url.pathname.match(/^\/audio\/([0-9a-f-]{36})\.mp3$/);
  if (request.method === "GET" && voz) {
    let audio;
    try {
      audio = await obtenerVoz(env, voz[1]);
    } catch (e) {
      // Sin cupo gratis de voz (o con una falla), suena un aviso ya grabado.
      console.error(JSON.stringify({ evento: "voz_fallo", detalle: String(e) }));
      audio = await obtenerFija(env, "ready");
    }
    if (!audio) throw new ErrorHttp(404, "Todavía no hay respuesta.");
    return mp3(audio);
  }

  // --- Página de prueba ---
  if (ruta === "POST /questions") {
    await exigirClave(request, env.PAGE_KEY);
    const { text } = await leerJson(request);
    const limpio = validarTexto(text, "text", MAX_TEXTO);
    return json({ id: await guardarPregunta(env, limpio) }, 201);
  }

  const consulta = url.pathname.match(/^\/questions\/([0-9a-f-]{36})$/);
  if (request.method === "GET" && consulta) {
    await exigirClave(request, env.PAGE_KEY);
    const p = await env.DB.prepare("SELECT id, creada, entregada, respuesta, respondida FROM preguntas WHERE id = ?").bind(consulta[1]).first();
    if (!p) throw new ErrorHttp(404, "No existe esa pregunta.");
    return json({
      id: p.id,
      estado: p.respondida ? "respondida" : p.entregada ? "muse_la_tiene" : "esperando_a_muse",
      respuesta: p.respuesta,
      segundos_hasta_que_muse_la_leyo: segundos(p.creada, p.entregada),
      segundos_hasta_la_respuesta: segundos(p.creada, p.respondida),
    });
  }

  // --- Lado de Muse ---
  // Aviso público para el hook de Muse: solo dice si hay algo pendiente, nunca el contenido.
  if (ruta === "GET /muse/check") {
    if (env.HOOK_KEY) await exigirClave(request, env.HOOK_KEY); // opcional; solo sirve para esta ruta
    const ahora = Date.now();
    // Cada consulta del timbre demuestra que Muse está despierto.
    // Se guarda como mucho cada 8 segundos, por muchas peticiones que lleguen.
    await env.DB.prepare(
      `INSERT INTO estado (clave, valor) VALUES ('latido', ?1)
       ON CONFLICT (clave) DO UPDATE SET valor = ?1 WHERE valor <= ?1 - 8000`,
    )
      .bind(ahora)
      .run();
    const p = await env.DB.prepare(
      "SELECT 1 FROM preguntas WHERE respondida IS NULL AND creada > ? AND (ultimo_intento IS NULL OR ultimo_intento < ?) LIMIT 1",
    )
      .bind(ahora - CADUCA_MS, ahora - REINTENTO_MS)
      .first();
    return json({ pending: Boolean(p) });
  }

  if (ruta === "GET /muse/pending") {
    await exigirClave(request, env.MUSE_KEY);
    // ?wait=25 mantiene la conexión abierta hasta que llegue una pregunta (máx. 25 s)
    const espera = Math.min(Math.max(Number(url.searchParams.get("wait")) || 0, 0), 25);
    const limite = Date.now() + espera * 1000;
    while (true) {
      const preguntas = await tomarPendientes(env.DB);
      if (preguntas.length || Date.now() + 2000 > limite) return json({ questions: preguntas.map((p) => ({ id: p.id, text: p.texto })) });
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  if (ruta === "POST /muse/answers") {
    await exigirClave(request, env.MUSE_KEY);
    const { id, answer } = await leerJson(request);
    if (typeof id !== "string") throw new ErrorHttp(400, "Falta 'id'.");
    const limpia = validarTexto(answer, "answer", MAX_RESPUESTA);
    const r = await env.DB.prepare(
      "UPDATE preguntas SET respuesta = ?, respondida = ? WHERE id = ? AND respondida IS NULL",
    )
      .bind(limpia, Date.now(), id)
      .run();
    if (r.meta.changes) {
      // Prepara la voz de una vez, para que Alexa no tenga que esperar.
      ctx.waitUntil(
        obtenerVoz(env, id).catch((e) =>
          console.error(JSON.stringify({ evento: "voz_fallo", detalle: String(e) })),
        ),
      );
      return json({ ok: true });
    }
    const existe = await env.DB.prepare("SELECT 1 FROM preguntas WHERE id = ?").bind(id).first();
    if (!existe) throw new ErrorHttp(404, "No existe esa pregunta.");
    return json({ ok: true, nota: "Ya estaba respondida; se conserva la primera respuesta." });
  }

  throw new ErrorHttp(404, "Ruta no encontrada.");
}

// ---------------------------------------------------------------- Idiomas

// "n" es el nombre que cada persona le puso a su Muse (variable AGENT_NAME).
const IDIOMAS = {
  es: {
    voz: "@cf/deepgram/aura-2-es",
    speaker: "javier",
    frases: (n) => ({
      inicio: `Aquí está ${n}. ¿Qué le pregunto?`,
      pedir: `¿Qué le pregunto a ${n}?`,
      ayuda: `Dime tu pregunta y se la paso a ${n}. Cuando me conteste, te lo digo. ¿Qué le pregunto?`,
      noEntendi: `No te entendí bien. ¿Qué le pregunto a ${n}?`,
      enviada: `Listo, ya le pregunté a ${n}.`,
      pensando: `${n} todavía lo está pensando. En cuanto conteste, te digo.`,
      sinPreguntas: `Todavía no le has preguntado nada a ${n}. ¿Qué le pregunto?`,
      dice: `${n} dice: `,
      asleep: `${n} está durmiendo. Abre la app de Muse para que despierte. En cuanto conteste, te digo.`,
      ready: `${n} ya respondió. Para escuchar la respuesta, di: Alexa, pregúntale a mi ${n} qué respondió.`,
    }),
    sobra: (n) => new RegExp(`^(alexa )?(preg[uú]ntale|p[ií]dele|dile) a (mi )?${n} (?=\\S)`, "i"),
    pideRespuesta: (n) => new RegExp(`^(y )?(que|qué) (me |te )?(respondi[oó]|contest[oó]|dijo)( (mi )?${n})?$`, "i"),
    // El modelo de voz separa la primera palabra ("cuál", "cómo"...); aquí se vuelve a unir.
    prefijos: {
      QueIntent: "qué", QueSubIntent: "que", CualIntent: "cuál", CualesIntent: "cuáles",
      QuienIntent: "quién", ComoIntent: "cómo", CuandoIntent: "cuándo", DondeIntent: "dónde",
      PorQueIntent: "por qué", ParaQueIntent: "para qué", CuantoIntent: "cuánto", CuantaIntent: "cuánta",
      CuantosIntent: "cuántos", CuantasIntent: "cuántas", SiIntent: "si", AQueIntent: "a qué",
      EnQueIntent: "en qué", DeQueIntent: "de qué", DimeIntent: "dime", BuscaIntent: "busca",
    },
  },
  en: {
    voz: "@cf/deepgram/aura-2-en",
    speaker: "apollo",
    frases: (n) => ({
      inicio: `${n} is here. What should I ask?`,
      pedir: `What should I ask ${n}?`,
      ayuda: `Tell me your question and I'll pass it to ${n}. I'll tell you the answer when it's ready. What should I ask?`,
      noEntendi: `Sorry, I didn't get that. What should I ask ${n}?`,
      enviada: `Okay, I asked ${n}.`,
      pensando: `${n} is still thinking. I'll tell you as soon as there's an answer.`,
      sinPreguntas: `You haven't asked ${n} anything yet. What should I ask?`,
      dice: `${n} says: `,
      asleep: `${n} is asleep. Open the Muse app to wake it up. I'll tell you as soon as there's an answer.`,
      ready: `${n} has answered. To hear it, say: Alexa, ask my ${n} what the answer was.`,
    }),
    sobra: (n) => new RegExp(`^(alexa )?(ask|tell) (my )?${n} (to )?(?=\\S)`, "i"),
    pideRespuesta: (n) =>
      new RegExp(`^what (did (he|she|they|it|${n}) (say|answer|reply)|(he|she|they|it|${n}) (said|answered|replied)|the answer was|was the answer)$`, "i"),
    prefijos: {
      WhatIntent: "what", WhatsIntent: "what's", WhoIntent: "who", WhosIntent: "who's",
      HowIntent: "how", WhenIntent: "when", WhereIntent: "where", WhyIntent: "why", WhichIntent: "which",
      IsIntent: "is", AreIntent: "are", DoesIntent: "does", DoIntent: "do", CanIntent: "can",
      WillIntent: "will", IfIntent: "if", TellMeIntent: "tell me", FindIntent: "find", SearchIntent: "search for",
    },
  },
};

const nombre = (env) => (env.AGENT_NAME || "Muse").trim();
const codigo = (env) => (env.LANGUAGE === "en" ? "en" : "es");

function idioma(env) {
  const { frases, sobra, pideRespuesta, ...resto } = IDIOMAS[codigo(env)];
  const n = nombre(env);
  const patron = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { ...resto, ...frases(n), sobra: sobra(patron), pideRespuesta: pideRespuesta(patron) };
}

// ---------------------------------------------------------------- Alexa

const CLIP_ESPERA_S = 5;
const MAX_CLIPS = 48; // 4 minutos esperando a Muse; después hay que preguntarle "qué respondió"
const CLIP_DORMIDO = 5; // a los 25 segundos, si Muse no ha leído la pregunta, Muse avisa que está dormido
const LATIDO_MS = 20000; // el timbre pasa cada 5 segundos; sin señal en 20, Muse está dormido

async function museDespierto(db) {
  const e = await db.prepare("SELECT valor FROM estado WHERE clave = 'latido'").first();
  return Boolean(e) && Date.now() - e.valor < LATIDO_MS;
}

async function atenderAlexa(request, env, origen) {
  const cuerpo = await verificarAlexa(request);
  const app = cuerpo.context?.System?.application?.applicationId ?? cuerpo.session?.application?.applicationId;
  if (!env.ALEXA_SKILL_ID || app !== env.ALEXA_SKILL_ID) {
    throw new ErrorHttp(403, "Skill no autorizada.");
  }
  const r = cuerpo.request;
  const t = idioma(env);
  console.log(JSON.stringify({ evento: "alexa", tipo: r.type, intent: r.intent?.name, token: r.token }));

  if (r.type === "LaunchRequest") return pedirPregunta(t, t.inicio);
  if (r.type === "AudioPlayer.PlaybackNearlyFinished") return siguienteAudio(env.DB, r.token, origen);
  if (r.type === "AudioPlayer.PlaybackFailed" && String(r.token).endsWith(":vivo")) {
    // Si el equipo no puede con el audio continuo, se sigue con clips cortos.
    console.error(JSON.stringify({ evento: r.type, error: r.error }));
    const id = r.token.split(":")[0];
    return { version: "1.0", response: { directives: [reproducir(`${origen}/audio/wait.mp3`, `${id}:0`)] } };
  }
  if (r.type === "AudioPlayer.PlaybackFailed" || r.type === "System.ExceptionEncountered") {
    console.error(JSON.stringify({ evento: r.type, error: r.error, causa: r.cause }));
    return vacia();
  }
  if (r.type !== "IntentRequest") return vacia();

  const intent = r.intent;
  switch (intent.name) {
    case "AMAZON.HelpIntent":
      return pedirPregunta(t, t.ayuda);
    case "AMAZON.FallbackIntent":
      return pedirPregunta(t, t.noEntendi);
    case "AMAZON.StopIntent":
    case "AMAZON.CancelIntent":
    case "AMAZON.PauseIntent":
      return { version: "1.0", response: { directives: [{ type: "AudioPlayer.Stop" }], shouldEndSession: true } };
    case "RespuestaIntent":
    case "AMAZON.ResumeIntent":
      return ultimaRespuesta(env, origen);
  }

  const dicho = intent.slots?.consulta?.value?.trim();
  if (!dicho) return pedirPregunta(t, t.pedir);
  const texto = [t.prefijos[intent.name], dicho]
    .filter(Boolean)
    .join(" ")
    .replace(t.sobra, "")
    .slice(0, MAX_TEXTO);
  if (t.pideRespuesta.test(texto)) {
    return ultimaRespuesta(env, origen);
  }
  const id = await guardarPregunta(env, texto);
  return (await museDespierto(env.DB))
    ? esperar(env, id, origen, t.enviada)
    : esperar(env, id, origen, t.asleep, true);
}

const vacia = () => ({ version: "1.0", response: {} });
const hablar = (text) => ({ type: "PlainText", text });

function pedirPregunta(t, texto) {
  return {
    version: "1.0",
    response: {
      outputSpeech: hablar(texto),
      reprompt: { outputSpeech: hablar(t.pedir) },
      shouldEndSession: false,
      directives: [
        {
          type: "Dialog.ElicitSlot",
          slotToElicit: "consulta",
          updatedIntent: {
            name: "ConsultaIntent",
            confirmationStatus: "NONE",
            slots: { consulta: { name: "consulta", confirmationStatus: "NONE" } },
          },
        },
      ],
    },
  };
}

function reproducir(url, token, anterior) {
  const stream = { url, token, offsetInMilliseconds: 0 };
  if (anterior) stream.expectedPreviousToken = anterior;
  return { type: "AudioPlayer.Play", playBehavior: anterior ? "ENQUEUE" : "REPLACE_ALL", audioItem: { stream } };
}

function esperar(env, id, origen, texto, avisado = false) {
  const directiva =
    env.AUDIO_MODE === "clips"
      ? reproducir(`${origen}/audio/wait.mp3`, `${id}:${avisado ? CLIP_DORMIDO + 1 : 0}`)
      : reproducir(`${origen}/audio/live/${id}.mp3${avisado ? "?told=1" : ""}`, `${id}:vivo`);
  return {
    version: "1.0",
    response: {
      outputSpeech: hablar(texto),
      directives: [directiva],
      shouldEndSession: true,
    },
  };
}

// Un solo audio continuo: silencio en tiempo real hasta que Muse conteste, y luego su voz.
// Así no depende de que el equipo avise que el audio está por terminar.
const ADELANTO_S = 3; // silencio que se envía por adelantado para que no se corte
// El plan gratis permite 50 consultas a D1 por petición: se revisa menos seguido y por menos tiempo.
const RITMO = {
  free: { cada: 3, maximo: 120 },
  paid: { cada: 1, maximo: CLIP_ESPERA_S * MAX_CLIPS },
};

function audioContinuo(env, id, avisado) {
  const { cada, maximo } = RITMO[env.PLAN] ?? RITMO.free;
  let abierto = true;
  const cuerpo = new ReadableStream({
    async start(c) {
      const inicio = Date.now();
      let enviado = 0; // segundos de audio enviados
      const enviar = (datos) => {
        c.enqueue(datos);
        enviado += datos.byteLength / 6000; // 48 kbps
      };
      const seguir = async () => {
        while (abierto) {
          const pasado = (Date.now() - inicio) / 1000;
          const p = await env.DB.prepare("SELECT entregada, respondida FROM preguntas WHERE id = ?").bind(id).first();
          if (!p || pasado > maximo) return;
          if (p.respondida) {
            enviar(await obtenerVoz(env, id).catch(() => obtenerFija(env, "ready")));
            enviar(silencio(1));
            return;
          }
          if (!avisado && pasado > 25 && !p.entregada && !(await museDespierto(env.DB))) {
            avisado = true;
            enviar(await obtenerFija(env, "asleep"));
          }
          if (enviado < pasado + cada + ADELANTO_S) enviar(silencio(pasado + cada + ADELANTO_S - enviado));
          await new Promise((r) => setTimeout(r, cada * 1000));
        }
      };
      seguir()
        .catch((e) => console.error(JSON.stringify({ evento: "vivo_fallo", detalle: String(e) })))
        .finally(() => {
          if (abierto) c.close();
          abierto = false;
        });
    },
    cancel() {
      abierto = false;
    },
  });
  return new Response(cuerpo, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}

// Alexa avisa que el audio actual está por terminar: toca poner la respuesta o seguir esperando.
async function siguienteAudio(db, token, origen) {
  const [id, n] = String(token).split(":");
  if (n === "vivo") {
    // El audio continuo se acabó sin respuesta (límite del plan gratis): se sigue con clips.
    const p = await db.prepare("SELECT respondida FROM preguntas WHERE id = ?").bind(id).first();
    if (!p || p.respondida) return vacia();
    const directiva = reproducir(`${origen}/audio/wait.mp3`, `${id}:${CLIP_DORMIDO + 1}`, token);
    return { version: "1.0", response: { directives: [directiva] } };
  }
  if (!/^\d+$/.test(n ?? "")) return vacia(); // ya sonó la respuesta
  // Hay que contestar rápido: si el audio termina antes, la espera se corta.
  const limite = Date.now() + 700;
  while (true) {
    const p = await db.prepare("SELECT entregada, respondida FROM preguntas WHERE id = ?").bind(id).first();
    if (!p) return vacia();
    let directiva;
    if (p.respondida) directiva = reproducir(`${origen}/audio/${id}.mp3`, `${id}:voz`, token);
    else if (Date.now() < limite) {
      await new Promise((r) => setTimeout(r, 800));
      continue;
    } else if (Number(n) + 1 >= MAX_CLIPS) return vacia();
    else {
      const sigue = Number(n) + 1;
      const clip = sigue === CLIP_DORMIDO && !p.entregada && !(await museDespierto(db)) ? "asleep" : "wait";
      directiva = reproducir(`${origen}/audio/${clip}.mp3`, `${id}:${sigue}`, token);
    }
    return { version: "1.0", response: { directives: [directiva] } };
  }
}

async function ultimaRespuesta(env, origen) {
  const t = idioma(env);
  const p = await env.DB.prepare("SELECT id, respuesta, entregada FROM preguntas ORDER BY creada DESC LIMIT 1").first();
  if (!p) return pedirPregunta(t, t.sinPreguntas);
  if (!p.respuesta) {
    return p.entregada || (await museDespierto(env.DB))
      ? esperar(env, p.id, origen, t.pensando)
      : esperar(env, p.id, origen, t.asleep, true);
  }
  return {
    version: "1.0",
    response: { outputSpeech: hablar(t.dice + p.respuesta), shouldEndSession: true },
  };
}

const mp3 = (datos) =>
  new Response(datos, { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=3600" } });

// MP3 en silencio: el mismo cuadro vacío (24 kHz, mono, 48 kbps, 24 ms) repetido.
function silencio(duracion = CLIP_ESPERA_S) {
  const datos = new Uint8Array(Math.ceil(duracion / 0.024) * 144);
  for (let i = 0; i < datos.length; i += 144) datos.set([0xff, 0xf3, 0x64, 0xc4], i);
  return datos;
}

// Tope diario para no salir nunca del cupo gratis de Workers AI: 10,000 neuronas al día,
// unos 3,600 caracteres con esta voz. Se deja un margen, porque el cupo es de toda la cuenta.
const TOPE_POR_DEFECTO = 2000;
const MAX_VOZ = 400;

async function generarVoz(env, text) {
  const dia = new Date().toISOString().slice(0, 10); // el cupo se reinicia a las 00:00 UTC
  const n = text.length;
  const cupo = await env.DB.prepare(
    `INSERT INTO voz_uso (dia, caracteres) VALUES (?1, ?2)
     ON CONFLICT (dia) DO UPDATE SET caracteres = caracteres + ?2 WHERE caracteres + ?2 <= ?3`,
  )
    .bind(dia, n, Number(env.DAILY_VOICE_CHARS) || TOPE_POR_DEFECTO)
    .run();
  if (!cupo.meta.changes) throw new Error("Tope gratis de voz alcanzado por hoy");
  const { voz, speaker } = idioma(env);
  const r = await env.AI.run(
    voz,
    { text, speaker: env.VOICE || speaker, encoding: "mp3" },
    { returnRawResponse: true },
  );
  if (!r.ok) throw new Error(`Voz: HTTP ${r.status}`);
  const audio = await r.arrayBuffer();
  if (!audio.byteLength) throw new Error("Voz vacía");
  return audio;
}

// Frases fijas: cada una se graba una sola vez y después se reutiliza sin costo.
async function obtenerFija(env, frase) {
  const texto = idioma(env)[frase];
  const clave = [codigo(env), nombre(env), env.VOICE || "", frase].join(":"); // si cambia el nombre, se graba de nuevo
  const g = await env.DB.prepare("SELECT audio FROM voz_fija WHERE clave = ?").bind(clave).first();
  if (g) return new Uint8Array(g.audio);
  const audio = await generarVoz(env, texto);
  await env.DB.prepare("INSERT OR IGNORE INTO voz_fija (clave, audio) VALUES (?, ?)").bind(clave, audio).run();
  return new Uint8Array(audio);
}

async function obtenerVoz(env, id) {
  const p = await env.DB.prepare("SELECT respuesta, audio FROM preguntas WHERE id = ?").bind(id).first();
  if (!p?.respuesta) return null;
  if (p.audio) return new Uint8Array(p.audio);
  const audio = await generarVoz(env, (idioma(env).dice + p.respuesta).slice(0, MAX_VOZ));
  await env.DB.prepare("UPDATE preguntas SET audio = ? WHERE id = ?").bind(audio, id).run();
  return new Uint8Array(audio);
}

// Comprueba que la petición viene de Amazon: certificado, firma y hora.
const certificados = new Map(); // solo certificados públicos ya validados

async function verificarAlexa(request) {
  const firma = request.headers.get("signature-256");
  const direccion = request.headers.get("signaturecertchainurl");
  if (!firma || !direccion) throw new ErrorHttp(400, "Petición sin firma de Alexa.");
  const bytes = await leerCuerpo(request, 100000);
  let valida = false;
  try {
    const clave = await claveDeAmazon(direccion);
    const sig = Uint8Array.from(atob(firma), (c) => c.charCodeAt(0));
    valida = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", clave, sig, bytes);
  } catch (e) {
    console.error(JSON.stringify({ evento: "firma_alexa", detalle: String(e) }));
  }
  if (!valida) throw new ErrorHttp(400, "Firma de Alexa no válida.");
  let cuerpo;
  try {
    cuerpo = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ErrorHttp(400, "El cuerpo debe ser JSON.");
  }
  if (!(Math.abs(Date.now() - Date.parse(cuerpo?.request?.timestamp)) <= 150000)) {
    throw new ErrorHttp(400, "Petición de Alexa vencida.");
  }
  return cuerpo;
}

async function claveDeAmazon(direccion) {
  const u = new URL(direccion);
  if (u.protocol !== "https:" || u.hostname !== "s3.amazonaws.com" || u.port || !u.pathname.startsWith("/echo.api/")) {
    throw new Error("Dirección de certificado no permitida");
  }
  const href = u.origin + u.pathname;
  const guardado = certificados.get(href);
  if (guardado && Date.now() < guardado.vence) return guardado.clave;

  const r = await fetch(href, { redirect: "manual" });
  if (!r.ok) throw new Error(`Certificado: HTTP ${r.status}`);
  const pems = (await r.text()).match(/-----BEGIN CERTIFICATE-----[^-]+-----END CERTIFICATE-----/g) ?? [];
  if (pems.length < 2) throw new Error("Cadena de certificados incompleta");
  const cadena = pems.map((p) => new X509Certificate(p));
  const [hoja] = cadena;
  const ahora = Date.now();
  if (ahora < Date.parse(hoja.validFrom) || ahora > Date.parse(hoja.validTo)) throw new Error("Certificado vencido");
  if (!(hoja.subjectAltName ?? "").split(/,\s*/).includes("DNS:echo-api.amazon.com")) throw new Error("Certificado de otro dominio");
  for (let i = 0; i + 1 < cadena.length; i++) {
    if (!cadena[i].verify(cadena[i + 1].publicKey)) throw new Error("Cadena de certificados no válida");
  }
  const clave = await crypto.subtle.importKey(
    "spki",
    hoja.publicKey.export({ type: "spki", format: "der" }),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  certificados.set(href, { clave, vence: Math.min(Date.parse(hoja.validTo), ahora + 3600000) });
  return clave;
}

// ---------------------------------------------------------------- Base de datos

async function guardarPregunta(env, texto) {
  const id = crypto.randomUUID();
  const ahora = Date.now();
  const dias = Number(env.RETENTION_DAYS) || 7; // el historial se borra solo
  await env.DB.batch([
    env.DB.prepare("INSERT INTO preguntas (id, texto, creada) VALUES (?, ?, ?)").bind(id, texto, ahora),
    env.DB.prepare("DELETE FROM preguntas WHERE creada < ?").bind(ahora - dias * 86400000),
  ]);
  return id;
}

// Marca y devuelve en un solo paso, para no entregar la misma pregunta dos veces.
async function tomarPendientes(db) {
  const ahora = Date.now();
  const { results } = await db
    .prepare(
      `UPDATE preguntas SET entregada = COALESCE(entregada, ?1), ultimo_intento = ?1
       WHERE id IN (
         SELECT id FROM preguntas
         WHERE respondida IS NULL AND creada > ?2
           AND (ultimo_intento IS NULL OR ultimo_intento < ?3)
         ORDER BY creada LIMIT 5)
       RETURNING id, texto`,
    )
    .bind(ahora, ahora - CADUCA_MS, ahora - REINTENTO_MS)
    .all();
  return results;
}

class ErrorHttp extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

async function exigirClave(request, esperada) {
  const recibida = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(recibida)),
    crypto.subtle.digest("SHA-256", enc.encode(esperada)),
  ]);
  if (!crypto.subtle.timingSafeEqual(a, b)) throw new ErrorHttp(401, "Clave incorrecta.");
}

// Cuenta los bytes mientras llegan: la cabecera Content-Length puede faltar.
async function leerCuerpo(request, maximo) {
  const partes = [];
  let total = 0;
  if (request.body) {
    const lector = request.body.getReader();
    while (true) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.byteLength;
      if (total > maximo) {
        await lector.cancel().catch(() => {});
        throw new ErrorHttp(413, "Mensaje demasiado grande.");
      }
      partes.push(value);
    }
  }
  const bytes = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    bytes.set(p, i);
    i += p.byteLength;
  }
  return bytes;
}

async function leerJson(request) {
  const bytes = await leerCuerpo(request, MAX_CUERPO);
  try {
    const datos = JSON.parse(new TextDecoder().decode(bytes));
    if (datos && typeof datos === "object") return datos;
  } catch {}
  throw new ErrorHttp(400, "El cuerpo debe ser JSON.");
}

function validarTexto(valor, campo, max) {
  if (typeof valor !== "string" || !valor.trim()) throw new ErrorHttp(400, `Falta '${campo}'.`);
  if (valor.length > max) throw new ErrorHttp(400, `'${campo}' supera ${max} caracteres.`);
  return valor.trim();
}

const segundos = (desde, hasta) => (hasta ? Math.round((hasta - desde) / 100) / 10 : null);
const json = (datos, status = 200) =>
  Response.json(datos, { status, headers: { "cache-control": "no-store" } });

const PAGINA = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Muse on Alexa</title>
<style>
:root{color-scheme:light dark}
body{font:17px/1.5 system-ui,sans-serif;max-width:34rem;margin:0 auto;padding:2rem 1rem}
label{display:block;margin:1rem 0 .25rem;font-weight:600}
input,button{font:inherit;padding:.65rem;width:100%;box-sizing:border-box}
button{margin-top:1rem;cursor:pointer}
#salida{margin-top:1.5rem;white-space:pre-wrap;overflow-wrap:anywhere}
</style></head><body>
<h1>Muse on Alexa</h1>
<form id="f">
<label for="clave">PAGE_KEY</label><input id="clave" type="password" autocomplete="off" required>
<label for="texto">Pregunta / Question</label><input id="texto" maxlength="2000" value="2+2?" required>
<button>Enviar / Send</button></form>
<div id="salida" role="status"></div>
<script>
const $=id=>document.getElementById(id);let turno=0;
$("f").onsubmit=async e=>{
  e.preventDefault();const mio=++turno,inicio=Date.now();
  const h={authorization:"Bearer "+$("clave").value,"content-type":"application/json"};
  const ver=t=>{if(mio===turno)$("salida").textContent=t};
  const pedir=async(u,o)=>{const r=await fetch(u,o),d=await r.json();if(!r.ok)throw new Error(d.error);return d};
  try{
    ver("Enviando / Sending...");
    const {id}=await pedir("/questions",{method:"POST",headers:h,body:JSON.stringify({text:$("texto").value})});
    while(mio===turno){
      const p=await pedir("/questions/"+id,{headers:h});
      if(p.estado==="respondida"){ver("Muse:\\n"+p.respuesta+"\\n\\nLeída / Read: "+p.segundos_hasta_que_muse_la_leyo+" s\\nRespondida / Answered: "+p.segundos_hasta_la_respuesta+" s");return}
      ver((p.estado==="muse_la_tiene"?"Muse ya la tiene / Muse has it... ":"Esperando a Muse / Waiting for Muse... ")+Math.round((Date.now()-inicio)/1000)+" s");
      await new Promise(r=>setTimeout(r,3000));
    }
  }catch(err){ver("Error: "+err.message)}
};
</script></body></html>`;
