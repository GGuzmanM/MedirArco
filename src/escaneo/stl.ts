import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

/**
 * Lectura de escaneos del pie en STL (binario y de texto), limpieza de piezas sueltas y
 * orientación automática: Z vertical, el largo del pie a lo largo de X y su punto más bajo en
 * el suelo (Z = 0). Igual que en el medidor de arco.
 */

/** Triángulos del archivo (9 números por triángulo). */
export function leerSTL(buf: ArrayBuffer): Float32Array {
  const dv = new DataView(buf)
  let binario = false
  if (buf.byteLength >= 84) {
    const n = dv.getUint32(80, true)
    if (84 + n * 50 === buf.byteLength) binario = true
    else {
      const cabeza = new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(buf.byteLength, 2048)))
      binario = !/^\s*solid[\s\S]*?facet/.test(cabeza)
    }
  }
  if (binario) {
    const n = dv.getUint32(80, true)
    if (84 + n * 50 > buf.byteLength) throw new Error('Archivo STL incompleto o dañado.')
    const pos = new Float32Array(n * 9)
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12
      for (let j = 0; j < 9; j++) pos[i * 9 + j] = dv.getFloat32(o + j * 4, true)
    }
    return pos
  }
  const texto = new TextDecoder().decode(new Uint8Array(buf))
  const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g
  const out: number[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(texto))) out.push(+m[1], +m[2], +m[3])
  if (!out.length || out.length % 9) throw new Error('No se encontraron triángulos válidos en el archivo.')
  return new Float32Array(out)
}

/**
 * Quita las piezas sueltas pequeñas del escaneo (restos que no son el pie): se queda con las
 * piezas de al menos el 20 % del tamaño de la más grande.
 */
export function quitarFragmentos(pos: Float32Array) {
  const tri = pos.length / 9
  const ids = new Map<string, number>()
  const tv = new Int32Array(tri * 3)
  for (let t = 0; t < tri; t++)
    for (let v = 0; v < 3; v++) {
      const o = t * 9 + v * 3
      const k = `${Math.round(pos[o] * 1e3)},${Math.round(pos[o + 1] * 1e3)},${Math.round(pos[o + 2] * 1e3)}`
      let id = ids.get(k)
      if (id === undefined) ids.set(k, (id = ids.size))
      tv[t * 3 + v] = id
    }
  const padre = new Int32Array(ids.size).map((_, i) => i)
  const raiz = (x: number) => {
    while (padre[x] !== x) {
      padre[x] = padre[padre[x]]
      x = padre[x]
    }
    return x
  }
  for (let t = 0; t < tri; t++) {
    const a = raiz(tv[t * 3])
    for (let v = 1; v < 3; v++) {
      const b = raiz(tv[t * 3 + v])
      if (a !== b) padre[b] = a
    }
  }
  const cuenta = new Map<number, number>()
  for (let t = 0; t < tri; t++) {
    const c = raiz(tv[t * 3])
    cuenta.set(c, (cuenta.get(c) ?? 0) + 1)
  }
  if (cuenta.size < 2) return { pos, quitadas: 0 }
  const mayor = Math.max(...cuenta.values())
  const quedan = new Set([...cuenta].filter(([, n]) => n >= mayor * 0.2).map(([c]) => c))
  const elegidos: number[] = []
  for (let t = 0; t < tri; t++) if (quedan.has(raiz(tv[t * 3]))) elegidos.push(t)
  const out = new Float32Array(elegidos.length * 9)
  elegidos.forEach((t, k) => out.set(pos.subarray(t * 9, t * 9 + 9), k * 9))
  return { pos: out, quitadas: cuenta.size - quedan.size }
}

/** Centra el modelo en X/Y y apoya su punto más bajo en el suelo (Z = 0). */
export function apoyarEnSuelo(g: BufferGeometry) {
  g.computeBoundingBox()
  const b = g.boundingBox!
  g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -b.min.z)
  g.computeBoundingBox()
  g.computeBoundingSphere()
}

/** Geometría lista para medir: sin piezas sueltas, Z vertical, largo en X, apoyada en el suelo. */
export function geometriaDeEscaneo(buf: ArrayBuffer) {
  const limpio = quitarFragmentos(leerSTL(buf))
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(limpio.pos, 3))
  g.computeVertexNormals()
  g.computeBoundingBox()
  // Orientación automática: si el lado más largo es la altura, el archivo venía con Y vertical
  let tam = g.boundingBox!.getSize(new Vector3())
  if (tam.z > tam.x && tam.z > tam.y) g.rotateX(-Math.PI / 2)
  g.computeBoundingBox()
  tam = g.boundingBox!.getSize(new Vector3())
  if (tam.y > tam.x) g.rotateZ(Math.PI / 2)
  apoyarEnSuelo(g)
  return { geometria: g, quitadas: limpio.quitadas }
}

/**
 * Sugerencia de lado a partir del nombre del archivo (solo sugiere; el doctor confirma).
 * 'D' derecho, 'I' izquierdo o null si no se sabe.
 */
export function ladoPorNombre(nombre: string): 'D' | 'I' | null {
  const n = nombre
    .replace(/\.stl$/i, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
  const partes = n.split(/[^a-z0-9]+/).filter(Boolean)
  const tiene = (lista: string[]) => partes.some((t) => lista.includes(t))
  const izquierdo = /izquierd|izda/.test(n) || tiene(['izq', 'left', 'l', 'i', 'pi'])
  const derecho = /derech|dcha/.test(n) || tiene(['der', 'dcho', 'right', 'r', 'd', 'pd'])
  if (izquierdo && !derecho) return 'I'
  if (derecho && !izquierdo) return 'D'
  return null
}
