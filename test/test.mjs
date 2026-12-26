// Simula a Alexa y a Muse contra el Worker real, sin tocar internet. Necesita openssl.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createSign } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as mfModulo from "miniflare";

const { Miniflare, Response } = mfModulo.default ?? mfModulo;
const raiz = new URL("..", import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, raiz), "utf8");

// Certificados falsos que imitan la cadena de Amazon.
const dir = mkdtempSync(join(tmpdir(), "muse-"));
const sh = (cmd) => execSync(cmd, { cwd: dir, stdio: "ignore", shell: "/bin/bash" });
sh(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.pem -subj "/CN=CA de prueba" -days 2`);
sh(`openssl req -newkey rsa:2048 -nodes -keyout h.key -out h.csr -subj "/CN=prueba"`);
for (const [nombre, dominio] of [["ok", "echo-api.amazon.com"], ["otro", "example.com"]]) {
  sh(`openssl x509 -req -in h.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 1 -extfile <(echo "subjectAltName=DNS:${dominio}") -out ${nombre}.crt && cat ${nombre}.crt ca.pem > ${nombre}.pem`);
}
const llave = readFileSync(join(dir, "h.key"));
const certs = { "/echo.api/ok.pem": readFileSync(join(dir, "ok.pem"), "utf8"), "/echo.api/otro.pem": readFileSync(join(dir, "otro.pem"), "utf8") };
rmSync(dir, { recursive: true });

const O = "https://muse.example.workers.dev";
const SKILL = "amzn1.ask.skill.prueba";
const VOZ = 6000; // bytes de la voz falsa

async function crear(vars = {}, extra = {}) {
  const mf = new Miniflare({
    workers: [
      {
        name: "pepe",
        modules: true,
        script: leer("src/worker.js"),
        compatibilityDate: "2026-08-06",
        compatibilityFlags: ["nodejs_compat"],
        bindings: { PAGE_KEY: "p", MUSE_KEY: "m", ALEXA_SKILL_ID: SKILL, PLAN: "paid", AGENT_NAME: "Pepe", ...vars },
        d1Databases: { DB: "prueba" },
        wrappedBindings: { AI: "ia" },
        ...extra,
        outboundService: (q) => {
          const pem = certs[new URL(q.url).pathname];
          return new Response(pem ?? "", { status: pem ? 200 : 404 });
        },
      },
      { name: "ia", modules: true, script: `export default () => ({ run: async () => new Response(new Uint8Array(${VOZ}).fill(7)) })` },
    ],
  });
  const db = await mf.getD1Database("DB");
  for (const sql of leer("schema.sql").split(";").map((x) => x.trim()).filter(Boolean)) await db.prepare(sql).run();

  const pedir = (ruta, init) => mf.dispatchFetch(O + ruta, init);
  const post = (ruta, clave, datos) => {
    const body = JSON.stringify(datos);
    return pedir(ruta, { method: "POST", body, headers: { authorization: `Bearer ${clave}`, "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) } });
  };
  const alexa = async (request, { app = SKILL, cert = "https://s3.amazonaws.com/echo.api/ok.pem", hora = Date.now(), alterar = false } = {}) => {
    let body = JSON.stringify({ version: "1.0", context: { System: { application: { applicationId: app } } }, request: { timestamp: new Date(hora).toISOString(), ...request } });
    const firma = createSign("RSA-SHA256").update(body).sign(llave, "base64");
    if (alterar) body = body.replace('"1.0"', '"1.1"');
    const r = await pedir("/alexa", { method: "POST", body, headers: { "signature-256": firma, signaturecertchainurl: cert, "content-length": String(Buffer.byteLength(body)) } });
    return { status: r.status, r: (await r.json()).response };
  };
  return { mf, db, pedir, post, alexa };
}
const intent = (name, valor) => ({ type: "IntentRequest", intent: { name, slots: valor ? { consulta: { name: "consulta", value: valor } } : {} } });
const flujo = (x) => x.r.directives[0].audioItem.stream;
const casi = (token) => ({ type: "AudioPlayer.PlaybackNearlyFinished", token });
const MUSE = { headers: { authorization: "Bearer m" } };

const { mf, db, pedir, post, alexa } = await crear();
try {
  // Seguridad
  const q = intent("QueIntent", "hora es");
  assert.equal((await alexa(q, { alterar: true })).status, 400);
  assert.equal((await alexa(q, { cert: "https://s3.amazonaws.com/echo.api/otro.pem" })).status, 400);
  assert.equal((await alexa(q, { cert: "https://malo.example/echo.api/ok.pem" })).status, 400);
  assert.equal((await alexa(q, { hora: Date.now() - 200000 })).status, 400);
  assert.equal((await alexa(q, { app: "otra" })).status, 403);
  assert.equal((await pedir("/muse/pending")).status, 401);
  assert.equal((await post("/questions", "m", { text: "x" })).status, 401);

  // Muse dormido: Pepe avisa al momento
  let x = await alexa(intent("CualIntent", "es la capital de colombia"));
  assert.match(x.r.outputSpeech.text, /Pepe está durmiendo.*app de Muse/);
  assert.match(flujo(x).url, /\?told=1$/);
  const id = flujo(x).token.split(":")[0];

  // Muse despierta, lee y contesta; el audio continuo entrega la respuesta y se cierra
  assert.deepEqual(await (await pedir("/muse/check")).json(), { pending: true });
  assert.match((await alexa(intent("RespuestaIntent"))).r.outputSpeech.text, /pensando/);
  assert.deepEqual((await (await pedir("/muse/pending", MUSE)).json()).questions, [{ id, text: "cuál es la capital de colombia" }]);
  assert.deepEqual((await (await pedir("/muse/pending", MUSE)).json()).questions, []);
  const vivo = await pedir(`/audio/live/${id}.mp3`);
  setTimeout(() => post("/muse/answers", "m", { id, answer: "Es Bogotá." }), 1500);
  const audio = new Uint8Array(await vivo.arrayBuffer());
  assert.equal(audio.filter((b) => b === 7).length, VOZ);
  assert.equal((await alexa(intent("RespuestaIntent"))).r.outputSpeech.text, "Pepe dice: Es Bogotá.");
  assert.deepEqual((await alexa(casi(`${id}:vivo`))).r, {});

  // Muse despierto
  x = await alexa(intent("ConsultaIntent", "pregúntale a pepe qué hora es"));
  assert.match(x.r.outputSpeech.text, /^Listo/);
  const id2 = flujo(x).token.split(":")[0];
  assert.equal((await db.prepare("SELECT texto FROM preguntas WHERE id = ?").bind(id2).first()).texto, "qué hora es");
  assert.match(flujo(await alexa(casi(`${id2}:vivo`))).url, /wait\.mp3$/);
  assert.match(flujo(await alexa({ type: "AudioPlayer.PlaybackFailed", token: `${id2}:vivo` })).url, /wait\.mp3$/);

  // Tope de voz: al llegar, suena el aviso grabado y no se gasta más
  assert.equal((await pedir("/audio/ready.mp3")).status, 200);
  await db.prepare("UPDATE voz_uso SET caracteres = 1999").run();
  await db.prepare("UPDATE preguntas SET respuesta = 'Las tres.', respondida = 1 WHERE id = ?").bind(id2).run();
  assert.equal((await pedir(`/audio/${id2}.mp3`)).status, 200);
  assert.equal((await db.prepare("SELECT caracteres FROM voz_uso").first()).caracteres, 1999);
} finally {
  await mf.dispose();
}

// Modo de clips
const c = await crear({ AUDIO_MODE: "clips", PLAN: "free" });
try {
  await c.pedir("/muse/check");
  const x = await c.alexa(intent("QueIntent", "hora es"));
  const id = flujo(x).token.split(":")[0];
  assert.equal(flujo(x).token, `${id}:0`);
  assert.equal(flujo(await c.alexa(casi(`${id}:0`))).token, `${id}:1`);
  await c.db.prepare("UPDATE estado SET valor = 0").run();
  assert.match(flujo(await c.alexa(casi(`${id}:4`))).url, /asleep\.mp3$/);
  await c.post("/muse/answers", "m", { id, answer: "Las tres." });
  assert.equal(flujo(await c.alexa(casi(`${id}:7`))).token, `${id}:voz`);
} finally {
  await c.mf.dispose();
}

// English
const e = await crear({ LANGUAGE: "en" });
try {
  assert.equal((await e.alexa({ type: "LaunchRequest" })).r.outputSpeech.text, "Pepe is here. What should I ask?");
  assert.match((await e.alexa(intent("WhatsIntent", "the capital of italy"))).r.outputSpeech.text, /asleep.*Muse app/);
  await e.pedir("/muse/check");
  const x = await e.alexa(intent("ConsultaIntent", "ask my pepe to find a recipe"));
  assert.equal(x.r.outputSpeech.text, "Okay, I asked Pepe.");
  const { questions } = await (await e.pedir("/muse/pending", MUSE)).json();
  assert.deepEqual(questions.map((q) => q.text), ["what's the capital of italy", "find a recipe"]);
  await e.post("/muse/answers", "m", { id: questions[1].id, answer: "Here is one." });
  assert.equal((await e.alexa(intent("WhatIntent", "did he say"))).r.outputSpeech.text, "Pepe says: Here is one.");
  assert.equal((await e.pedir("/audio/asleep.mp3")).status, 200);
  assert.equal((await e.db.prepare("SELECT clave FROM voz_fija").first()).clave, "en:Pepe::asleep");
} finally {
  await e.mf.dispose();
}

// Nombre propio, y el predeterminado
const l = await crear({ AGENT_NAME: "Luna (2)", VOICE: "celeste" });
try {
  await l.pedir("/muse/check");
  assert.equal((await l.alexa(intent("ConsultaIntent", "pregúntale a mi luna (2) qué hora es"))).r.outputSpeech.text, "Listo, ya le pregunté a Luna (2).");
  assert.equal((await l.db.prepare("SELECT texto FROM preguntas").first()).texto, "qué hora es");
} finally {
  await l.mf.dispose();
}
const d = await crear({ AGENT_NAME: "" });
try {
  assert.match((await d.alexa({ type: "LaunchRequest" })).r.outputSpeech.text, /^Aquí está Muse/);
} finally {
  await d.mf.dispose();
}

// Endurecimiento / Hardening
const h = await crear({ HOOK_KEY: "h" }, { ratelimits: { LIMITER: { namespace_id: "1", simple: { limit: 40, period: 60 } } } });
try {
  const chunked = (ruta, headers = {}) =>
    h.pedir(ruta, { method: "POST", duplex: "half", headers, body: new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(20000).fill(32)); if ((this.n = (this.n ?? 0) + 1) > 9) c.close(); } }) });
  assert.equal((await chunked("/questions", { authorization: "Bearer p" })).status, 413);
  assert.equal((await chunked("/alexa", { "signature-256": "x", signaturecertchainurl: "x" })).status, 413);

  const hook = { headers: { authorization: "Bearer h" } };
  assert.equal((await h.pedir("/muse/check")).status, 401);
  assert.equal((await h.pedir("/muse/pending", hook)).status, 401);
  assert.equal((await h.pedir("/muse/check", hook)).status, 200);
  const latido = () => h.db.prepare("SELECT valor FROM estado").first("valor");
  const antes = await latido();
  await new Promise((r) => setTimeout(r, 20));
  await h.pedir("/muse/check", hook);
  assert.equal(await latido(), antes);

  const vieja = "33333333-3333-4333-8333-333333333333";
  await h.db.prepare("INSERT INTO preguntas (id, texto, creada) VALUES (?, 'x', ?)").bind(vieja, Date.now() - 11 * 60000).run();
  assert.equal((await h.pedir(`/audio/live/${vieja}.mp3`)).status, 404);
  await h.db.prepare("UPDATE preguntas SET creada = ? WHERE id = ?").bind(Date.now() - 8 * 86400000, vieja).run();
  await h.post("/questions", "p", { text: "nueva" });
  assert.equal(await h.db.prepare("SELECT COUNT(*) n FROM preguntas").first("n"), 1);

  const pagina = await h.pedir("/");
  const nonce = /'nonce-([^']+)'/.exec(pagina.headers.get("content-security-policy"))[1];
  assert.ok((await pagina.text()).includes(`<script nonce="${nonce}">`));

  const estados = [];
  for (let i = 0; i < 45; i++) estados.push((await h.pedir("/audio/wait.mp3")).status);
  assert.ok(estados.includes(429));
  assert.equal((await h.alexa({ type: "LaunchRequest" })).status, 200);
} finally {
  await h.mf.dispose();
}

// Cada intent con texto libre del modelo debe existir en el Worker
for (const codigo of ["es", "en"]) {
  const { intents } = JSON.parse(leer(`alexa/${codigo}.json`)).interactionModel.languageModel;
  for (const { name, slots } of intents) {
    if (slots?.length && name !== "ConsultaIntent") assert.ok(leer("src/worker.js").includes(`${name}: "`), name);
  }
}
console.log("Todo bien / All good");
