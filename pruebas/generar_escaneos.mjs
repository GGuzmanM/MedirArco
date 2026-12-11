// Genera dos escaneos de prueba (no son de ningún paciente) en pruebas/salida/:
//   sintetico_izquierdo.stl  STL binario, arco de 16 mm, con una pieza suelta que el programa debe quitar
//   sintetico_derecho.stl    STL de texto, arco de 8 mm (es el izquierdo espejado)
// Uso: npm run escaneos-prueba, y después abrirlos con "Abrir STL".
//
// Resultado esperado con "Arco automático" (los dos pies miden 250 × 96 × 70 mm):
//   izquierdo 15,69 mm (índice 6,3 %)  → adulto: pie neutro
//   derecho    7,84 mm (índice 3,1 %)  → adulto: pie plano grado 2
// Si esos números cambian sin haber tocado la medición a propósito, algo se rompió.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const suave = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Triángulos de un pie esquemático: planta con arco de alto H en el lado `lado` (+1 o −1), costados y empeine. */
function triangulos({ largo = 250, H = 16, lado = 1, piezaSuelta = false }) {
  const NX = 125
  const NV = 40
  const medioAncho = (x) => {
    const u = x / largo
    const base = 30 + 18 * suave(0.35, 0.75, u) // talón angosto, antepié ancho
    const talon = Math.min(1, Math.sqrt(Math.max(u, 0) / 0.1))
    const punta = Math.min(1, Math.sqrt(Math.max(1 - u, 0) / 0.12))
    return Math.max(0.5, base * talon * punta)
  }
  const planta = (x, v) => {
    const t = Math.min(1, Math.max(0, (x / largo - 0.28) / 0.44))
    return H * Math.sin(Math.PI * t) ** 2 * suave(-0.2, 1, v * lado)
  }
  const empeine = (x, v) => 45 + 25 * (1 - v * v) * (1 - 0.6 * (x / largo))
  const P = (i, j, arriba) => {
    const x = (i / NX) * largo
    const v = -1 + (2 * j) / NV
    return [x, v * medioAncho(x), arriba ? empeine(x, v) : planta(x, v)]
  }
  const tris = []
  const cuadro = (a, b, c, d) => tris.push(a, b, c, a, c, d)
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NV; j++) {
      cuadro(P(i, j, 0), P(i, j + 1, 0), P(i + 1, j + 1, 0), P(i + 1, j, 0))
      cuadro(P(i, j, 1), P(i + 1, j, 1), P(i + 1, j + 1, 1), P(i, j + 1, 1))
    }
  for (let i = 0; i < NX; i++) for (const j of [0, NV]) cuadro(P(i, j, 0), P(i + 1, j, 0), P(i + 1, j, 1), P(i, j, 1))
  for (let j = 0; j < NV; j++) for (const i of [0, NX]) cuadro(P(i, j, 0), P(i, j + 1, 0), P(i, j + 1, 1), P(i, j, 1))
  if (piezaSuelta) {
    const a = [largo + 30, 0, 5], b = [largo + 36, 0, 5], c = [largo + 33, 6, 5], d = [largo + 33, 3, 11]
    tris.push(a, b, c, a, b, d, b, c, d, c, a, d)
  }
  return tris
}

function stlBinario(tris) {
  const n = tris.length / 3
  const buf = Buffer.alloc(84 + n * 50)
  buf.writeUInt32LE(n, 80)
  for (let t = 0; t < n; t++)
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) buf.writeFloatLE(tris[t * 3 + k][c], 84 + t * 50 + 12 + k * 12 + c * 4)
  return buf
}

function stlTexto(tris) {
  const out = ['solid pie']
  for (let t = 0; t < tris.length; t += 3) {
    out.push(' facet normal 0 0 0', '  outer loop')
    for (let k = 0; k < 3; k++) out.push('   vertex ' + tris[t + k].map((v) => v.toFixed(4)).join(' '))
    out.push('  endloop', ' endfacet')
  }
  out.push('endsolid pie', '')
  return out.join('\n')
}

const salida = join(dirname(fileURLToPath(import.meta.url)), 'salida')
mkdirSync(salida, { recursive: true })
writeFileSync(join(salida, 'sintetico_izquierdo.stl'), stlBinario(triangulos({ H: 16, lado: 1, piezaSuelta: true })))
writeFileSync(join(salida, 'sintetico_derecho.stl'), stlTexto(triangulos({ H: 8, lado: -1 })))
console.log(`Listo: ${salida}`)
console.log('Esperado con "Arco automático": izquierdo 15,69 mm (6,3 %), derecho 7,84 mm (3,1 %).')
