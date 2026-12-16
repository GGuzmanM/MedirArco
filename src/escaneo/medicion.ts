import { Vector3, type BufferGeometry } from 'three'

/**
 * Medición del arco en un escaneo del pie (mismo método que el medidor de arco):
 *  1) cuadrícula vista desde abajo con la altura más baja del modelo en cada celda (la planta);
 *  2) tramo central del apoyo (30 %–70 % del largo que apoya), donde está el arco;
 *  3) lado interno: el lado cuya planta está más levantada en ese tramo;
 *  4) en cada corte, la planta más alta de ese lado, con una mediana de 5 cortes para ignorar picos.
 * La clasificación del pie usa el Arch Index de la huella (ver archIndex), no esta altura.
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

// ---------------------------------------------------------------- arch index

/** Componentes conexas (8 vecinos) de una máscara nx × ny: id de cada celda (−1 = fuera) y tamaños. */
function componentes(m: Uint8Array, nx: number, ny: number) {
  const comp = new Int32Array(nx * ny).fill(-1)
  const tamanos: number[] = []
  const pila: number[] = []
  for (let k0 = 0; k0 < m.length; k0++) {
    if (!m[k0] || comp[k0] >= 0) continue
    const id = tamanos.length
    let t = 0
    comp[k0] = id
    pila.push(k0)
    while (pila.length) {
      const k = pila.pop()!
      t++
      const i = Math.floor(k / ny), j = k % ny
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++) {
          const a = i + di, b = j + dj
          if (a < 0 || b < 0 || a >= nx || b >= ny) continue
          const v = a * ny + b
          if (m[v] && comp[v] < 0) {
            comp[v] = id
            pila.push(v)
          }
        }
    }
    tamanos.push(t)
  }
  return { comp, tamanos }
}

/** Desde cuántos mm más allá de la fila más ancha del antepié se busca el apoyo del dedo gordo. */
const DEDO_GORDO_DESDE_MM = 25
/** Ancho (mm) de la franja junto al borde interno donde se mira el dedo gordo. */
const DEDO_GORDO_FRANJA_MM = 12
/** Si la planta bajo el dedo gordo no baja de esta altura (mm), el dedo está levantado (Windlass). */
const DEDO_GORDO_LEVANTADO_MM = 6

/** Radio (mm) con que se separan los dedos: un puente de apoyo más angosto que 2 × esto se corta. */
const CORTE_DEDOS_MM = 5

/**
 * Arch Index (Cavanagh y Rodgers, 1987): área del tercio medio de la huella ÷ área total de la
 * huella sin dedos. La huella son las celdas de la planta a 2 mm del suelo o menos (cuadrícula de
 * 1 mm). El largo (sin dedos) se divide en tercios a lo largo del eje X.
 *
 * Dedos: en los escaneos suelen quedar unidos al antepié por puentes delgados. Se "abre" la huella
 * con un disco de 5 mm (erosión y luego dilatación): los puentes de menos de 10 mm se cortan y, más
 * allá del antepié (hacia los dedos), se quita lo que queda suelto o es pequeño (< 20 % de la zona
 * mayor). Además, el dedo gordo suele apoyar pegado al antepié con un cuello ancho: se corta donde,
 * más allá del antepié, el apoyo se parte en tramos (hueco entre dedos). Del antepié hacia el
 * talón no se quita nada, para no perder una franja delgada de mediopié en un pie cavo. Las manchas
 * sueltas muy pequeñas (< 5 % de la mayor) son ruido.
 */
export function archIndex(g: BufferGeometry, escala: number) {
  const G = cuadriculaPlantar(g, 1, escala)
  const { bajo, nx, ny } = G
  const umbral = CONTACTO_MM / escala
  const n = nx * ny
  const m = new Uint8Array(n)
  for (let k = 0; k < n; k++) m[k] = bajo[k] <= umbral ? 1 : 0

  // Ruido: manchas sueltas muy pequeñas
  const orig = componentes(m, nx, ny)
  if (!orig.tamanos.length) return null
  const mayorOrig = Math.max(...orig.tamanos)
  for (let k = 0; k < n; k++) if (m[k] && orig.tamanos[orig.comp[k]] < 0.05 * mayorOrig) m[k] = 0

  // Antepié: la fila de apoyo más ancha (promedio de 9 mm); los dedos están más allá
  const ancho = new Float32Array(nx)
  let c0 = -1, c1 = -1
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) ancho[i] += m[i * ny + j]
    if (ancho[i]) {
      if (c0 < 0) c0 = i
      c1 = i
    }
  }
  let iBola = c0, mejor = -1
  for (let i = c0; i <= c1; i++) {
    let t = 0
    for (let k = -4; k <= 4; k++) t += ancho[Math.min(nx - 1, Math.max(0, i + k))]
    if (t > mejor) {
      mejor = t
      iBola = i
    }
  }
  const dedos = iBola - c0 >= c1 - iBola ? 1 : -1 // hacia dónde (en i) están los dedos
  // Línea de los dedos: más allá del antepié, la primera fila donde el apoyo se parte en dos o más
  // tramos durante 3 mm seguidos (el hueco entre dedos). Lo que sigue son dedos, aunque el dedo gordo
  // esté pegado al antepié. Un antepié sin dedos apoyados no se parte y no se corta.
  const tramos = (i: number) => {
    let t = 0
    for (let j = 0; j < ny; j++) if (m[i * ny + j] && (j === 0 || !m[i * ny + j - 1])) t++
    return t
  }
  let iDedos = dedos > 0 ? c1 + 1 : c0 - 1
  for (let i = iBola, seguidas = 0; i >= c0 && i <= c1; i += dedos) {
    seguidas = tramos(i) >= 2 ? seguidas + 1 : 0
    if (seguidas === 3) {
      iDedos = i - 2 * dedos
      break
    }
  }

  // Apertura con un disco: erosión, zonas grandes, dilatación dentro de la huella
  const r = Math.max(1, Math.round(CORTE_DEDOS_MM / (G.celda * escala)))
  const disco: [number, number][] = []
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (a * a + b * b <= r * r) disco.push([a, b])
  const erosion = new Uint8Array(n)
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      if (!m[i * ny + j]) continue
      let dentro = 1
      for (const [a, b] of disco) {
        const x = i + a, y = j + b
        if (x < 0 || y < 0 || x >= nx || y >= ny || !m[x * ny + y]) {
          dentro = 0
          break
        }
      }
      erosion[i * ny + j] = dentro
    }
  const ero = componentes(erosion, nx, ny)
  const mayorEro = ero.tamanos.length ? Math.max(...ero.tamanos) : 0
  const alcanzado = new Uint8Array(n)
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const id = ero.comp[i * ny + j]
      if (id < 0 || ero.tamanos[id] < 0.2 * mayorEro) continue
      for (const [a, b] of disco) {
        const x = i + a, y = j + b
        if (x >= 0 && y >= 0 && x < nx && y < ny && m[x * ny + y]) alcanzado[x * ny + y] = 1
      }
    }

  const queda = new Uint8Array(n)
  let quitadas = 0
  let i0 = nx, i1 = -1
  for (let k = 0; k < n; k++) {
    if (!m[k]) continue
    const i = Math.floor(k / ny)
    if ((i - iDedos) * dedos >= 0 || (!alcanzado[k] && (i - iBola) * dedos > 0)) {
      quitadas++
      continue
    }
    queda[k] = 1
    if (i < i0) i0 = i
    if (i > i1) i1 = i
  }
  if (i1 - i0 < 30) return null // menos de 3 cm de huella: no es un pie apoyado
  // Tercios por el centro de cada celda (de i0 al borde de i1)
  const largo = i1 + 1 - i0
  const tercios = [0, 0, 0]
  for (let k = 0; k < n; k++) {
    if (!queda[k]) continue
    const u = (Math.floor(k / ny) + 0.5 - i0) / largo
    tercios[u < 1 / 3 ? 0 : u < 2 / 3 ? 1 : 2]++
  }
  const [talon, medio, antepie] = dedos > 0 ? tercios : [tercios[2], tercios[1], tercios[0]]
  const total = talon + medio + antepie
  const mm2 = (G.celda * escala) ** 2

  // Dedo gordo (prueba de Windlass): desde 25 mm más allá de la fila más ancha del antepié, en cada
  // fila la planta más baja de la franja de 12 mm junto al borde interno (ahí está el dedo gordo,
  // sin tocar el segundo dedo). La mediana de esas filas es su altura: si pasa de 6 mm, no apoya.
  let dedoGordo: { alturaMm: number; levantado: boolean } | null = null
  const ladoInterno = buscarArco(g, escala)?.lado
  if (ladoInterno) {
    const cel = G.celda * escala
    const franja = Math.round(DEDO_GORDO_FRANJA_MM / cel)
    const alturas: number[] = []
    for (let i = iBola + Math.round(DEDO_GORDO_DESDE_MM / cel) * dedos; i >= 0 && i < nx; i += dedos) {
      let borde = -1
      for (let t = 0; t < ny; t++) {
        const j = ladoInterno < 0 ? t : ny - 1 - t
        if (bajo[i * ny + j] !== Infinity) {
          borde = j
          break
        }
      }
      if (borde < 0) continue
      let fila = Infinity
      for (let t = 0; t <= franja; t++) {
        const j = borde - t * ladoInterno
        if (j >= 0 && j < ny) fila = Math.min(fila, bajo[i * ny + j])
      }
      alturas.push(fila * escala)
    }
    // Hacen falta al menos 5 mm de dedo escaneado para decir algo
    if (alturas.length * cel >= 5) {
      alturas.sort((x, y) => x - y)
      const alturaMm = alturas[Math.floor(alturas.length / 2)]
      dedoGordo = { alturaMm, levantado: alturaMm > DEDO_GORDO_LEVANTADO_MM }
    }
  }

  return {
    indice: medio / total,
    /** Áreas en mm²: talón, mediopié, antepié (sin dedos). */
    areas: [talon * mm2, medio * mm2, antepie * mm2] as [number, number, number],
    /** Largo de la huella sin dedos (mm). */
    largoMm: largo * G.celda * escala,
    /** Área de apoyo que se descartó como dedos o ruido (mm²). */
    dedosMm2: quitadas * mm2,
    /** Altura más baja bajo el dedo gordo (null si el escaneo no lo muestra). Levantado = Windlass. */
    dedoGordo,
    /** Huella usada (1 = cuenta) en la cuadrícula de 1 mm, para dibujarla; tercios entre i0 e i1. */
    mapa: { queda, contacto: m, nx, ny, i0, i1, minX: G.minX, minY: G.minY, celda: G.celda },
  }
}

// ---------------------------------------------------------------- clasificación

/**
 * Clasificación de Cavanagh y Rodgers con el Arch Index: cavo ≤ 0,21; normal entre 0,21 y 0,26;
 * plano ≥ 0,26. Los mismos cortes para todas las edades (estudiados en adultos).
 */
export const CORTES_AI = [0.21, 0.26] as const
export type TipoAI = 'cavo' | 'normal' | 'plano'
/** De más cavo a más plano (orden creciente del índice). */
export const CLASES_AI: TipoAI[] = ['cavo', 'normal', 'plano']
export const INFO_AI: Record<TipoAI, { nombre: string; corto: string; color: string; rango: string }> = {
  cavo: { nombre: 'Pie cavo', corto: 'Cavo', color: '#e8842a', rango: '≤ 0,21' },
  normal: { nombre: 'Pie normal', corto: 'Normal', color: '#2a9d62', rango: '0,21 – 0,26' },
  plano: { nombre: 'Pie plano', corto: 'Plano', color: '#3f7fd9', rango: '≥ 0,26' },
}

export function clasificarAI(indice: number) {
  const k = indice <= CORTES_AI[0] ? 0 : indice < CORTES_AI[1] ? 1 : 2
  return { k, tipo: CLASES_AI[k] }
}

// ---------------------------------------------------------------- grupos de edad

/** Grupo de edad del paciente: con el Arch Index ya no cambia los cortes, solo da avisos. */
export const GRUPOS = {
  nino35: { nombre: 'Niño 3–5', titulo: 'Niño', edad: '3 a 5 años', pequeno: true },
  nino68: { nombre: 'Niño 6–8', titulo: 'Niño', edad: '6 a 8 años', pequeno: true },
  nino911: { nombre: 'Niño 9–11', titulo: 'Niño', edad: '9 a 11 años', pequeno: false },
  joven: { nombre: 'Joven 12–17', titulo: 'Joven', edad: '12 a 17 años', pequeno: false },
  adulto: { nombre: 'Adulto 18–59', titulo: 'Adulto', edad: '18 a 59 años', pequeno: false },
  mayor: { nombre: 'Adulto mayor', titulo: 'Adulto mayor', edad: '60 años o más', pequeno: false },
} as const
export type Grupo = keyof typeof GRUPOS
export const ORDEN_GRUPOS: Grupo[] = ['nino35', 'nino68', 'nino911', 'joven', 'adulto', 'mayor']
