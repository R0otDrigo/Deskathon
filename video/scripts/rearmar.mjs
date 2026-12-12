// Vuelve a armar un clip desde sus cuadros ya capturados: node rearmar.mjs E2 celular
import { armar, navegador, prepararMarco } from "./lib.mjs";
const [nombre, modo = "escritorio"] = process.argv.slice(2);
if (modo === "celular") { const b = await navegador(); await prepararMarco(b); await b.close(); }
console.log(armar(nombre, { modo }));
