import { Vector3, type BufferGeometry } from 'three'
import type { TipoPie } from '../tipos'

/**
 * Medición del arco en un escaneo del pie (mismo método que el medidor de arco):
 *  1) cuadrícula vista desde abajo con la altura más baja del modelo en cada celda (la planta);
 *  2) tramo central del apoyo (30 %–70 % del largo que apoya), donde está el arco;
 *  3) lado interno: el lado cuya planta está más levantada en ese tramo;
 *  4) en cada corte, la planta más alta de ese lado, con una mediana de 5 cortes para ignorar picos.
 * Clasificación por grupo de edad con el índice del arco = altura ÷ largo del pie × 100.
 *
 * El escaneo está en sus unidades (Z vertical, largo en X); `escala` pasa de esas unidades a mm.
 */

type Cuadricula = { bajo: Float32Array; nx: number; ny: number; celda: number; minX: number; minY: number }

const cache = new WeakMap<BufferGeometry, Map<string, Cuadricula>>()

/** Hay que llamarla si la geometría cambia (girar, voltear, cambiar de eje). */
export function olvidarCuadriculas(g: BufferGeometry) {
  cache.delete(g)
}

/** Altura más baja del modelo en cada celda (vista desde abajo). Se guarda por geometría. */
export function cuadriculaPlantar(g: BufferGeometry, celdaMm: number, escala: number): Cuadricula {
  let porGeometria = cache.get(g)
  if (!porGeometria) cache.set(g, (porGeometria = new Map()))
  const clave = `${celdaMm}@${escala}`
  const hecha = porGeometria.get(clave)
  if (hecha) return hecha
  g.computeBoundingBox()
  const b = g.boundingBox!
  const pos = g.attributes.position.array as Float32Array
  const celda = celdaMm / escala
  const nx = Math.ceil((b.max.x - b.min.x) / celda) + 1
  const ny = Math.ceil((b.max.y - b.min.y) / celda) + 1
  const bajo = new Float32Array(nx * ny).fill(Infinity)
  const poner = (x: number, y: number, z: number) => {
    const k = Math.floor((x - b.min.x) / celda) * ny + Math.floor((y - b.min.y) / celda)
    if (z < bajo[k]) bajo[k] = z
  }
  // Cada triángulo se muestrea con la densidad de la cuadrícula (los grandes se subdividen)
  for (let t = 0; t < pos.length; t += 9) {
    const ax = pos[t], ay = pos[t + 1], az = pos[t + 2]
    const bx = pos[t + 3], by = pos[t + 4], bz = pos[t + 5]
    const cx = pos[t + 6], cy = pos[t + 7], cz = pos[t + 8]
    const lado = Math.max(Math.hypot(bx - ax, by - ay), Math.hypot(cx - bx, cy - by), Math.hypot(ax - cx, ay - cy))
    const n = Math.min(24, Math.max(1, Math.ceil(lado / celda)))
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n, v = j / n, w = 1 - u - v
        poner(ax * w + bx * u + cx * v, ay * w + by * u + cy * v, az * w + bz * u + cz * v)
      }
  }
  const out = { bajo, nx, ny, celda, minX: b.min.x, minY: b.min.y }
  porGeometria.set(clave, out)
  return out
}

/** Contacto con el suelo para la huella (mm). */
const CONTACTO_MM = 2

/**
 * Zona de apoyo: celdas de la planta a 2 mm del suelo o menos. Indica hacia dónde están los dedos
 * (el apoyo más ancho es el antepié) y qué tramo del pie apoya.
 */
export function huella(g: BufferGeometry, escala: number) {
  const G = cuadriculaPlantar(g, 1, escala)
  const { bajo, nx, ny } = G
  const umbral = CONTACTO_MM / escala
  const ancho = new Float32Array(nx)
  let c0 = -1, c1 = -1
  for (let i = 0; i < nx; i++) {
    let mn = -1, mx = -1
    for (let j = 0; j < ny; j++) {
      const z = bajo[i * ny + j]
      if (z !== Infinity && z <= umbral) {
        if (mn < 0) mn = j
        mx = j
      }
    }
    if (mn >= 0) {
      ancho[i] = mx - mn + 1
      if (c0 < 0) c0 = i
      c1 = i
    }
  }
  if (c0 < 0) return null
  // El apoyo más ancho (promedio de 9 mm) es el antepié: indica hacia qué lado están los dedos
  let iMax = c0, mejor = -1
  for (let i = c0; i <= c1; i++) {
    let t = 0
    for (let k = -4; k <= 4; k++) t += ancho[Math.min(nx - 1, Math.max(0, i + k))]
    if (t > mejor) {
      mejor = t
      iMax = i
    }
  }
  const dedos = iMax - c0 >= c1 - iMax ? 1 : -1
  const filaI = (r: number) => (dedos > 0 ? r : nx - 1 - r)
  const rc0 = dedos > 0 ? c0 : nx - 1 - c1
  const rc1 = dedos > 0 ? c1 : nx - 1 - c0
  /** Posición X (unidades del archivo) del corte r (contado desde el talón). */
  const xDe = (r: number) => G.minX + (filaI(r) + 0.5) * G.celda
  return { rc0, rc1, xDe }
}

/** Busca el punto más alto de la planta del arco interno. */
export function buscarArco(g: BufferGeometry, escala: number) {
  const { bajo, nx, ny, celda, minX, minY } = cuadriculaPlantar(g, 2, escala)
  // Un arco no sube más de 60 mm (no se usa la altura del modelo: en escaneos que son solo la
  // planta, ese límite cortaba el arco)
  const tope = 60 / escala
  const j0 = Math.floor((0 - minY) / celda) // centro (y = 0)
  let i1 = Math.floor(nx * 0.3)
  let i2 = Math.ceil(nx * 0.7)
  const F = huella(g, escala)
  if (F) {
    const xa = F.xDe(F.rc0 + Math.round(0.3 * (F.rc1 - F.rc0)))
    const xb = F.xDe(F.rc0 + Math.round(0.7 * (F.rc1 - F.rc0)))
    i1 = Math.max(0, Math.floor((Math.min(xa, xb) - minX) / celda))
    i2 = Math.min(nx - 1, Math.ceil((Math.max(xa, xb) - minX) / celda))
  }
  type Punto = { i: number; j: number; z: number }
  // Para cada corte y cada lado: la planta más alta, sin contar la celda del borde (puede ser pared)
  const perfilLado = (lado: number) => {
    const perfil: Punto[] = []
    for (let i = i1; i <= i2; i++) {
      const celdas: Punto[] = []
      for (let j = lado < 0 ? 0 : ny - 1; lado < 0 ? j < j0 : j > j0; j -= lado) {
        const z = bajo[i * ny + j]
        if (z !== Infinity) celdas.push({ i, j, z })
      }
      let mejor: Punto | null = null
      for (const c of celdas.slice(1)) if (c.z <= tope && (!mejor || c.z > mejor.z)) mejor = c
      perfil.push(mejor ?? { i, j: -1, z: -Infinity })
    }
    return perfil
  }
  const lados = [-1, 1].map((lado) => {
    const perfil = perfilLado(lado)
    const validos = perfil.filter((p) => p.z > -Infinity)
    const media = validos.length ? validos.reduce((a, p) => a + p.z, 0) / validos.length : -Infinity
    return { lado, perfil, media }
  })
  const interno = lados[0].media >= lados[1].media ? lados[0] : lados[1]
  if (interno.media === -Infinity) return null
  // Mediana de 5 cortes (10 mm) para que un pico suelto no gane
  let mejor: Punto | null = null
  interno.perfil.forEach((p, k) => {
    const ventana = interno.perfil
      .slice(Math.max(0, k - 2), k + 3)
      .map((q) => q.z)
      .filter((z) => z > -Infinity)
      .sort((a, b) => a - b)
    if (ventana.length < 3 || p.j < 0) return
    const z = ventana[Math.floor(ventana.length / 2)]
    if (!mejor || z > mejor.z) mejor = { i: p.i, j: p.j, z }
  })
  const m = mejor as Punto | null
  if (!m || m.z <= 0) return null
  return {
    punto: new Vector3(minX + (m.i + 0.5) * celda, minY + (m.j + 0.5) * celda, m.z),
    /** −1 o +1: lado (Y) donde está el arco interno. */
    lado: interno.lado,
  }
}

// ---------------------------------------------------------------- clasificación

/**
 * Límites del índice del arco por grupo de edad, entre: plano G3 | plano G2 | plano G1 | neutro |
 * cavo G1 | cavo G2 | cavo G3. VALORES PROPUESTOS, pendientes de validación clínica.
 * Suponen un escaneo de pie (con carga).
 */
export const GRUPOS = {
  nino35: { nombre: 'Niño 3–5', titulo: 'Niño', edad: '3 a 5 años', pequeno: true, cortes: [1, 2, 3, 7, 9, 11] },
  nino68: { nombre: 'Niño 6–8', titulo: 'Niño', edad: '6 a 8 años', pequeno: true, cortes: [1.5, 3, 4.5, 8.5, 10.5, 12.5] },
  nino911: { nombre: 'Niño 9–11', titulo: 'Niño', edad: '9 a 11 años', pequeno: false, cortes: [2, 3, 5, 9, 11, 13] },
  joven: { nombre: 'Joven 12–17', titulo: 'Joven', edad: '12 a 17 años', pequeno: false, cortes: [2, 3.5, 5.5, 9.5, 11.5, 13.5] },
  adulto: { nombre: 'Adulto 18–59', titulo: 'Adulto', edad: '18 a 59 años', pequeno: false, cortes: [2, 4, 6, 10, 12, 14] },
  mayor: { nombre: 'Adulto mayor', titulo: 'Adulto mayor', edad: '60 años o más', pequeno: false, cortes: [2, 3.5, 5.5, 10, 12, 14] },
} as const
export type Grupo = keyof typeof GRUPOS
export const ORDEN_GRUPOS: Grupo[] = ['nino35', 'nino68', 'nino911', 'joven', 'adulto', 'mayor']

/** De más plano a más cavo (la misma escala de tipos de pie del Visor de Pisada). */
export const CLASES: TipoPie[] = ['P3', 'P2', 'P1', 'N', 'C1', 'C2', 'C3']

/** Índice del arco (%) y su clase según el grupo. Plano: menor que el límite; neutro y cavo lo incluyen. */
export function clasificar(grupo: Grupo, alturaMm: number, largoMm: number) {
  const c = GRUPOS[grupo].cortes
  const indice = (alturaMm / largoMm) * 100
  const k =
    indice < c[0] ? 0 : indice < c[1] ? 1 : indice < c[2] ? 2 : indice <= c[3] ? 3 : indice <= c[4] ? 4 : indice <= c[5] ? 5 : 6
  return { indice, k, tipo: CLASES[k] }
}

/** Rango del índice de cada clase en un grupo: [desde, hasta] (null = sin límite). */
export function rangoClase(grupo: Grupo, k: number): [number | null, number | null] {
  const c = GRUPOS[grupo].cortes
  return k === 0 ? [null, c[0]] : k === 6 ? [c[5], null] : [c[k - 1], c[k]]
}
