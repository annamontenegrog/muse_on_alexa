// Pone el nombre de tu Muse y el idioma en todos los archivos que los usan.
// Sets your Muse's name and language in every file that uses them.
//
//   npm run setup -- "Pepe" es
//   npm run setup -- "Luna" en
import { readFileSync, writeFileSync } from "node:fs";

const [nombre = "", idioma = ""] = process.argv.slice(2).map((x) => x.trim());
const salir = (m) => {
  console.error(m);
  process.exit(1);
};
if (!nombre || !["es", "en"].includes(idioma)) salir('Uso / Usage: npm run setup -- "Pepe" es|en');
if (nombre.length > 40 || !/^\p{L}[\p{L}' ]*$/u.test(nombre)) {
  salir("El nombre solo puede tener letras y espacios; escribe los números con palabras.\nThe name can only have letters and spaces; spell out numbers.");
}

const raiz = new URL("..", import.meta.url);
const editar = (ruta, cambiar) => {
  const url = new URL(ruta, raiz);
  const antes = readFileSync(url, "utf8");
  writeFileSync(url, cambiar(antes));
};
const poner = (texto, clave, valor) => {
  const patron = new RegExp(`("${clave}":\\s*)"[^"]*"`);
  if (!patron.test(texto)) salir(`No encontré / Not found: ${clave}`);
  return texto.replace(patron, (_, inicio) => inicio + JSON.stringify(valor));
};

editar("wrangler.jsonc", (t) => poner(poner(t, "AGENT_NAME", nombre), "LANGUAGE", idioma));
const invocacion = { es: `mi ${nombre.toLowerCase()}`, en: `my ${nombre.toLowerCase()}` };
for (const codigo of ["es", "en"]) editar(`alexa/${codigo}.json`, (t) => poner(t, "invocationName", invocacion[codigo]));

console.log(idioma === "es"
  ? `Listo. Dirás: "Alexa, pregúntale a ${invocacion.es}..."\nPega alexa/es.json en la consola de Alexa y publica con: npm run deploy`
  : `Done. You'll say: "Alexa, ask ${invocacion.en}..."\nPaste alexa/en.json into the Alexa console and deploy with: npm run deploy`);
