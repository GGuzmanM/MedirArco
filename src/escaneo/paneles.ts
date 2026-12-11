import {
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  GridHelper,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OrthographicCamera,
  Quaternion,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three'
import type { Pie } from '../tipos'
import { escalaMm, useEscaneo, valorMm, type Herramienta, type Medida, type Punto3 } from './estado'
import { buscarArco, olvidarCuadriculas } from './medicion'
import { apoyarEnSuelo, geometriaDeEscaneo, ladoPorNombre } from './stl'

/**
 * Paneles 3D de Medir Arco: uno por pie, con cámara ortográfica, cubo de vistas, herramientas
 * de medida (altura desde el suelo, cota vertical, distancia) y arco automático. Cada panel lleva
 * su propio three.js (un lienzo por pie). Los paneles viven mientras la página esté abierta.
 */

// ---------------------------------------------------------------- colores (los del tema, src/index.css)

const COLOR = {
  piel: 0xe2b49c,
  cota: '#3f7fd9',
  seleccion: '#e8842a',
  cuadricula: 0xc9c4bc,
  cuadriculaSuave: 0xe2ded7,
  caraCubo: '#fbfaf8',
  bordeCubo: '#c9c4bc',
  textoCubo: '#2b2925',
  caraCuboActiva: 0xe8f0fb,
}

// ---------------------------------------------------------------- vistas

const v3 = (p: Punto3) => new Vector3(...p)

export type Vista = 'interno' | 'externo' | 'frente' | 'atras' | 'arriba' | 'abajo' | 'iso'
export const ORDEN_VISTAS: Vista[] = ['interno', 'externo', 'frente', 'atras', 'arriba', 'abajo', 'iso']

/**
 * Dirección de la cámara (desde el modelo) en cada vista del pie izquierdo. Escaneos con los dedos
 * hacia +X y la vertical en Z, como los de Podoscan: el arco (lado interno) del pie izquierdo queda
 * en −Y y el del derecho en +Y.
 */
const DIRECCION: Record<Vista, Punto3> = {
  interno: [0, -1, 0],
  externo: [0, 1, 0],
  frente: [1, 0, 0],
  atras: [-1, 0, 0],
  arriba: [0, 0, 1],
  abajo: [0, 0, -1],
  iso: [-1, -1, 1],
}

/** El pie derecho ve sus costados espejados (interno = el del arco) y, con la opción espejo, todas sus vistas. */
const espejarVista = (nombre: Vista, P: PanelPie) =>
  P.espejado() || (P.lado === 'D' && (nombre === 'interno' || nombre === 'externo'))

function orientacionVista(nombre: Vista, P: PanelPie) {
  const q = quatVista(v3(DIRECCION[nombre]))
  return espejarVista(nombre, P) ? quatEspejo(q) : q
}

/** Dirección → orientación de cámara. Desde arriba o abajo, "arriba" es Y. */
function quatVista(dir: Vector3) {
  const d = dir.clone().normalize()
  const arriba = Math.abs(d.z) > 0.999 ? new Vector3(0, d.z > 0 ? 1 : -1, 0) : new Vector3(0, 0, 1)
  return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(d, new Vector3(), arriba))
}

/**
 * Orientación espejo respecto del plano XZ: mira el otro pie desde el lado opuesto (los dos pies
 * son simétricos, así ambos muestran su arco interno). El eje "derecha" se invierte para que siga
 * siendo una rotación.
 */
function quatEspejo(q: Quaternion) {
  const eje = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(q).multiply(new Vector3(1, -1, 1))
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(eje(1, 0, 0).negate(), eje(0, 1, 0), eje(0, 0, 1)))
}

function nombreVista(P: PanelPie): Vista | '' {
  const d = new Vector3(0, 0, 1).applyQuaternion(P.camara.quaternion)
  return (
    ORDEN_VISTAS.find((k) => {
      const [x, y, z] = DIRECCION[k]
      return new Vector3(x, espejarVista(k, P) ? -y : y, z).normalize().distanceTo(d) < 1e-3
    }) ?? ''
  )
}

// ---------------------------------------------------------------- cubo de vistas

const TAM_CUBO = 92
const MARGEN_CUBO = 10
/**
 * Caras en el orden de BoxGeometry: +X, −X, +Y, −Y, +Z, −Z. Los costados se nombran según el pie
 * (interno = el del arco); "izquierdo/derecho" se confundía con el pie de cada panel.
 */
function carasCubo(lado: Pie) {
  const derecho = lado === 'D'
  return [
    { texto: 'FRONTAL', giro: Math.PI / 2 },
    { texto: 'POSTERIOR', giro: -Math.PI / 2 },
    { texto: derecho ? 'INTERNO' : 'EXTERNO', giro: Math.PI },
    { texto: derecho ? 'EXTERNO' : 'INTERNO', giro: 0 },
    { texto: 'SUPERIOR', giro: 0 },
    { texto: 'INFERIOR', giro: Math.PI },
  ]
}
/** Caras de arriba y abajo: con la vista espejada sus textos se giran media vuelta para que se lean. */
const CARAS_PLANAS = [4, 5]

function texturaCara(texto: string, giro: number) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = COLOR.caraCubo
  g.fillRect(0, 0, 256, 256)
  g.strokeStyle = COLOR.bordeCubo
  g.lineWidth = 10
  g.strokeRect(5, 5, 246, 246)
  g.fillStyle = COLOR.textoCubo
  g.font = '600 40px "Inter Variable", system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const palabras = texto.split(' ')
  palabras.forEach((w, k) => g.fillText(w, 128, 128 + (k - (palabras.length - 1) / 2) * 46))
  const tex = new CanvasTexture(c)
  tex.center.set(0.5, 0.5)
  tex.rotation = giro
  tex.anisotropy = 4
  return tex
}

function crearCubo(lado: Pie) {
  const escena = new Scene()
  const camara = new OrthographicCamera(-1.75, 1.75, 1.75, -1.75, 0.1, 20)
  const caras = carasCubo(lado)
  const materiales = caras.map((f) => new MeshBasicMaterial({ map: texturaCara(f.texto, f.giro), color: 0xffffff }))
  const malla = new Mesh(new BoxGeometry(2, 2, 2), materiales)
  const bordes = new LineSegments(new EdgesGeometry(malla.geometry), new LineBasicMaterial({ color: 0xb9b3aa }))
  escena.add(malla, bordes)
  return { escena, camara, malla, materiales, giros: caras.map((f) => f.giro), encima: -1 }
}

// ---------------------------------------------------------------- panel de un pie

const raycaster = new Raycaster()
/**
 * Los escaneos de podoscopio suelen ser una superficie abierta (la planta): se dibujan las dos
 * caras, si no se ven en pedazos al girarlos.
 */
const MATERIAL_PIE = new MeshStandardMaterial({
  color: COLOR.piel,
  roughness: 0.75,
  metalness: 0,
  flatShading: true,
  side: DoubleSide,
})

export const NOMBRE_PIE: Record<Pie, string> = { D: 'Pie derecho', I: 'Pie izquierdo' }

type Arrastre = { x0: number; y0: number; x: number; y: number; boton: number; movido: boolean; modo: 'girar' | 'mover' | 'cubo'; cubo: { dir: Vector3 | null } | null }

export class PanelPie {
  readonly lado: Pie
  /** Contenedor que React coloca en la página (se mueve entre montajes). */
  readonly elemento: HTMLDivElement
  readonly canvas: HTMLCanvasElement
  readonly svg: SVGSVGElement
  readonly pista: HTMLDivElement
  readonly renderer: WebGLRenderer
  readonly escena = new Scene()
  readonly camara = new OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
  readonly cubo: ReturnType<typeof crearCubo>
  malla: Mesh | null = null
  cuadricula: GridHelper | null = null
  objetivo = new Vector3()
  radio = 100
  distancia = 400
  medioAlto = 100
  vista: Vista | '' = ''
  /** Primer punto de una cota o distancia en curso. */
  pendiente: Vector3 | null = null
  /** Punto bajo el cursor (sobre el plano de la vista). */
  cursor: Vector3 | null = null
  sucio = true

  constructor(lado: Pie) {
    this.lado = lado
    this.cubo = crearCubo(lado)
    this.elemento = document.createElement('div')
    this.elemento.className = 'escaneo-vista'
    this.canvas = document.createElement('canvas')
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    this.pista = document.createElement('div')
    this.pista.className = 'escaneo-pista'
    this.elemento.append(this.canvas, this.svg, this.pista)
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(window.devicePixelRatio || 1)
    this.escena.add(this.camara)
    this.escena.add(new HemisphereLight(0xffffff, 0xd8d2c8, 1.1))
    const clave = new DirectionalLight(0xffffff, 1.5)
    clave.position.set(0.35, 0.5, 1)
    const destino = new Object3D()
    destino.position.set(0, 0, -1)
    this.camara.add(clave, destino)
    clave.target = destino
    this.camara.quaternion.copy(this.orientacionInicial())
    this.vista = nombreVista(this)
    this.eventos()
    new ResizeObserver(() => this.redimensionar()).observe(this.elemento)
  }

  /** El pie derecho se ve desde el lado opuesto (opción), para ver su arco interno. */
  espejado() {
    return this.lado === 'D' && useEscaneo.getState().opciones.espejo
  }

  /** Costado interno del pie izquierdo; el derecho lo mira igual o, con la opción espejo, desde su lado interno. */
  orientacionInicial() {
    const q = quatVista(v3(DIRECCION.interno))
    return this.espejado() ? quatEspejo(q) : q
  }

  escala() {
    return escalaMm(useEscaneo.getState().opciones)
  }

  pedirDibujo() {
    this.sucio = true
  }

  // ------------------------------------------------------------ modelo

  cargar(buf: ArrayBuffer, nombre: string) {
    let res: ReturnType<typeof geometriaDeEscaneo>
    try {
      res = geometriaDeEscaneo(buf)
    } catch (e) {
      alert(`No se pudo abrir "${nombre}":\n${(e as Error).message}`)
      return
    }
    this.limpiar()
    this.malla = new Mesh(res.geometria, MATERIAL_PIE)
    this.escena.add(this.malla)
    this.armarCuadricula()
    useEscaneo.getState().setArchivo(this.lado, { nombre, tamMm: this.tamanoMm(), quitadas: res.quitadas })
    useEscaneo.getState().setActivo(this.lado)
    this.vistaInicial()
  }

  tamanoMm(): Punto3 {
    const s = this.malla!.geometry.boundingBox!.getSize(new Vector3()).multiplyScalar(this.escala())
    return [s.x, s.y, s.z]
  }

  limpiar() {
    if (this.malla) {
      this.escena.remove(this.malla)
      this.malla.geometry.dispose()
      this.malla = null
    }
    if (this.cuadricula) {
      this.escena.remove(this.cuadricula)
      this.cuadricula.geometry.dispose()
      this.cuadricula = null
    }
    this.pendiente = null
    this.cursor = null
    this.pedirDibujo()
  }

  quitar() {
    this.limpiar()
    useEscaneo.getState().setArchivo(this.lado, null)
  }

  armarCuadricula() {
    if (this.cuadricula) {
      this.escena.remove(this.cuadricula)
      this.cuadricula.geometry.dispose()
      this.cuadricula = null
    }
    if (!this.malla) return
    const tam = this.malla.geometry.boundingBox!.getSize(new Vector3())
    const ext = Math.max(tam.x, tam.y) * 1.5
    const cm = 10 / this.escala() // 1 cm en unidades del archivo
    const div = Math.max(2, Math.min(200, Math.ceil(ext / cm)))
    const g = new GridHelper(div * cm, div, COLOR.cuadricula, COLOR.cuadriculaSuave)
    g.rotation.x = Math.PI / 2
    const m = g.material as LineBasicMaterial
    m.transparent = true
    m.opacity = 0.8
    g.visible = useEscaneo.getState().opciones.cuadricula
    this.cuadricula = g
    this.escena.add(g)
    this.pedirDibujo()
  }

  /** Gira, voltea o cambia el eje del modelo (borra sus medidas). */
  transformar(fn: (g: BufferGeometry) => void) {
    if (!this.malla) return
    const st = useEscaneo.getState()
    if (st.medidas[this.lado].length && !confirm(`Al cambiar la orientación se borran las medidas del ${NOMBRE_PIE[this.lado].toLowerCase()}. ¿Continuar?`))
      return
    fn(this.malla.geometry)
    apoyarEnSuelo(this.malla.geometry)
    olvidarCuadriculas(this.malla.geometry)
    st.borrarMedidasDe(this.lado)
    this.pendiente = null
    this.armarCuadricula()
    const archivo = st.archivos[this.lado]
    if (archivo) st.setArchivo(this.lado, { ...archivo, tamMm: this.tamanoMm() })
    encuadrar(afectados(this))
  }

  // ------------------------------------------------------------ cámara

  redimensionar() {
    const w = this.elemento.clientWidth
    const h = this.elemento.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    const a = w / h
    const c = this.camara
    c.left = -this.medioAlto * a
    c.right = this.medioAlto * a
    c.top = this.medioAlto
    c.bottom = -this.medioAlto
    c.updateProjectionMatrix()
    this.pedirDibujo()
  }

  actualizarCamara() {
    const off = new Vector3(0, 0, this.distancia).applyQuaternion(this.camara.quaternion)
    this.camara.position.copy(this.objetivo).add(off)
    this.camara.updateMatrixWorld()
    this.pedirDibujo()
  }

  /** Centro y medio alto de vista que necesita el pie desde la dirección actual. */
  medirEncuadre() {
    const b = this.malla!.geometry.boundingBox!
    const inv = this.camara.quaternion.clone().invert()
    const lo = new Vector3(Infinity, Infinity, Infinity)
    const hi = new Vector3(-Infinity, -Infinity, -Infinity)
    for (let i = 0; i < 8; i++) {
      const c = new Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyQuaternion(inv)
      lo.min(c)
      hi.max(c)
    }
    const aspecto = this.elemento.clientWidth / Math.max(1, this.elemento.clientHeight) || 1
    return {
      centro: lo.clone().add(hi).multiplyScalar(0.5).applyQuaternion(this.camara.quaternion),
      medio: Math.max((hi.y - lo.y) / 2, (hi.x - lo.x) / 2 / aspecto) * 1.25,
    }
  }

  /** Vista de un pie recién cargado: la de costado (el derecho, desde el otro lado), o la del otro pie si están vinculadas. */
  vistaInicial() {
    const otro = PANELES[this.lado === 'D' ? 'I' : 'D']
    if (vinculadas() && otro?.malla) {
      this.camara.quaternion.copy(otro.espejado() !== this.espejado() ? quatEspejo(otro.camara.quaternion) : otro.camara.quaternion)
    } else {
      this.camara.quaternion.copy(this.orientacionInicial())
    }
    this.vista = nombreVista(this)
    encuadrar(vinculadas() ? visibles() : [this])
    actualizarPistas()
  }

  girar(dx: number, dy: number) {
    const qz = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -dx * 0.008)
    const qx = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -dy * 0.008)
    this.camara.quaternion.premultiply(qz).multiply(qx).normalize()
    this.actualizarCamara()
    sincronizarDesde(this)
    for (const p of afectados(this)) p.vista = ''
  }

  mundoPorPixel() {
    return (this.camara.top - this.camara.bottom) / this.camara.zoom / Math.max(1, this.elemento.clientHeight)
  }

  mover(dx: number, dy: number) {
    const k = this.mundoPorPixel()
    const der = new Vector3(1, 0, 0).applyQuaternion(this.camara.quaternion)
    const arr = new Vector3(0, 1, 0).applyQuaternion(this.camara.quaternion)
    this.objetivo.addScaledVector(der, -dx * k).addScaledVector(arr, dy * k)
    this.actualizarCamara()
  }

  ndc(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect()
    return new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }

  /** Punto bajo el cursor sobre el plano de la pantalla que pasa por el centro de la vista. */
  puntoPlano(ndc: Vector2) {
    const p = new Vector3(ndc.x, ndc.y, 0).unproject(this.camara)
    const adelante = this.camara.getWorldDirection(new Vector3())
    return p.addScaledVector(adelante, this.objetivo.clone().sub(p).dot(adelante))
  }

  /** Punto sobre el modelo; si no lo toca, sobre el plano de la vista. */
  puntoModelo(ndc: Vector2) {
    if (this.malla) {
      raycaster.setFromCamera(ndc, this.camara)
      const hit = raycaster.intersectObject(this.malla, false)[0]
      if (hit) return hit.point.clone()
    }
    return this.puntoPlano(ndc)
  }

  zoomEn(ndc: Vector2, factor: number) {
    const zoom = Math.min(200, Math.max(0.05, this.camara.zoom * factor))
    for (const p of afectados(this)) {
      // El pie bajo el cursor se acerca hacia el cursor; el otro, hacia el mismo punto de su vista
      const antes = p.puntoPlano(ndc)
      p.camara.zoom = zoom
      p.camara.updateProjectionMatrix()
      p.objetivo.add(antes.sub(p.puntoPlano(ndc)))
      p.actualizarCamara()
    }
  }

  aPantalla(p: Vector3) {
    const v = p.clone().project(this.camara)
    return { x: ((v.x + 1) / 2) * this.elemento.clientWidth, y: ((1 - v.y) / 2) * this.elemento.clientHeight }
  }

  // ------------------------------------------------------------ cubo

  rectCubo() {
    return { x: this.elemento.clientWidth - TAM_CUBO - MARGEN_CUBO, y: MARGEN_CUBO, w: TAM_CUBO, h: TAM_CUBO }
  }

  /** Zona del cubo bajo el cursor (cara, arista o esquina) como dirección de vista. */
  tocaCubo(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect()
    const rc = this.rectCubo()
    const x = e.clientX - r.left - rc.x
    const y = e.clientY - r.top - rc.y
    if (x < 0 || y < 0 || x > rc.w || y > rc.h) return null
    raycaster.setFromCamera(new Vector2((x / rc.w) * 2 - 1, -(y / rc.h) * 2 + 1), this.cubo.camara)
    const hit = raycaster.intersectObject(this.cubo.malla, false)[0]
    if (!hit) return { dir: null, cara: -1 }
    const p = hit.point
    const sg = (v: number) => (Math.abs(v) > 0.55 ? Math.sign(v) : 0)
    return { dir: new Vector3(sg(p.x), sg(p.y), sg(p.z)), cara: hit.face?.materialIndex ?? -1 }
  }

  resaltarCubo(cara: number) {
    if (this.cubo.encima === cara) return
    this.cubo.encima = cara
    this.cubo.materiales.forEach((m, k) => m.color.set(k === cara ? COLOR.caraCuboActiva : 0xffffff))
    this.pedirDibujo()
  }

  dibujarCubo() {
    const C = this.cubo
    const rc = this.rectCubo()
    const H = this.elemento.clientHeight
    C.camara.quaternion.copy(this.camara.quaternion)
    C.camara.position.set(0, 0, 6).applyQuaternion(C.camara.quaternion)
    C.camara.updateMatrixWorld()
    const extra = this.espejado() ? Math.PI : 0
    for (const k of CARAS_PLANAS) C.materiales[k].map!.rotation = C.giros[k] + extra
    const R = this.renderer
    R.autoClear = false
    R.setScissorTest(true)
    R.setScissor(rc.x, H - rc.y - rc.h, rc.w, rc.h)
    R.setViewport(rc.x, H - rc.y - rc.h, rc.w, rc.h)
    R.clearDepth()
    R.render(C.escena, C.camara)
    R.setScissorTest(false)
    R.setViewport(0, 0, this.elemento.clientWidth, H)
    R.autoClear = true
  }

  // ------------------------------------------------------------ medidas

  clic(e: PointerEvent) {
    const st = useEscaneo.getState()
    if (!this.malla || st.herramienta === 'nav') return
    const p = this.puntoModelo(this.ndc(e))
    if (st.herramienta === 'altura') {
      st.agregarMedida(this.lado, { tipo: 'altura', auto: false, a: [p.x, p.y, 0], b: [p.x, p.y, p.z] })
    } else if (!this.pendiente) {
      for (const otro of Object.values(PANELES)) if (otro && otro !== this) otro.pendiente = null
      this.pendiente = p
      pedirDibujoTodos()
    } else {
      const b = st.herramienta === 'vertical' ? new Vector3(this.pendiente.x, this.pendiente.y, p.z) : p
      st.agregarMedida(this.lado, {
        tipo: st.herramienta,
        auto: false,
        a: this.pendiente.toArray() as Punto3,
        b: b.toArray() as Punto3,
      })
      this.pendiente = null
    }
    actualizarPistas()
  }

  dibujarCotas() {
    const w = this.elemento.clientWidth
    const h = this.elemento.clientHeight
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
    if (!this.malla) {
      this.svg.innerHTML = ''
      return
    }
    const st = useEscaneo.getState()
    const escala = this.escala()
    let out = ''
    for (const m of st.medidas[this.lado]) out += this.cota(m.tipo, v3(m.a), v3(m.b), valorMm(m, escala), m.id === st.seleccion ? 'sel' : '')
    if (st.herramienta !== 'nav' && this.cursor) {
      if (st.herramienta === 'altura') {
        const b = this.cursor
        out += this.cota('altura', new Vector3(b.x, b.y, 0), b, Math.abs(b.z) * escala, 'previa')
      } else if (this.pendiente) {
        const b = st.herramienta === 'vertical' ? new Vector3(this.pendiente.x, this.pendiente.y, this.cursor.z) : this.cursor
        const val = st.herramienta === 'distancia' ? this.pendiente.distanceTo(b) * escala : Math.abs(b.z - this.pendiente.z) * escala
        out += this.cota(st.herramienta, this.pendiente, b, val, 'previa')
      }
    }
    if (this.pendiente) {
      const p = this.aPantalla(this.pendiente)
      out += `<g class="cota"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4"/></g>`
    }
    this.svg.innerHTML = out
  }

  /** Cota dibujada en SVG sobre el 3D (como en el medidor). */
  cota(tipo: Medida['tipo'], a: Vector3, b: Vector3, valor: number, clase: string) {
    const s1 = this.aPantalla(a)
    const s2 = this.aPantalla(b)
    const texto = valor.toFixed(2)
    let out = `<g class="cota ${clase}">`
    if (tipo === 'distancia') {
      let dx = s2.x - s1.x
      let dy = s2.y - s1.y
      const largo = Math.hypot(dx, dy) || 1
      dx /= largo
      dy /= largo
      let nx = -dy
      let ny = dx
      if (ny > 0) {
        nx = -nx
        ny = -ny
      }
      out += linea(s1, s2)
      out += linea(sumar(s1, nx, ny, 7), sumar(s1, nx, ny, -7)) + linea(sumar(s2, nx, ny, 7), sumar(s2, nx, ny, -7))
      let ang = (Math.atan2(dy, dx) * 180) / Math.PI
      if (ang > 90) ang -= 180
      if (ang < -90) ang += 180
      out += etiqueta(sumar({ x: (s1.x + s2.x) / 2, y: (s1.y + s2.y) / 2 }, nx, ny, 8), ang, texto)
    } else {
      // Dirección "arriba" del mundo vista en pantalla
      const o = this.aPantalla(a)
      const u = this.aPantalla(a.clone().add(new Vector3(0, 0, 1)))
      let ux = u.x - o.x
      let uy = u.y - o.y
      const pxPorUnidad = Math.hypot(ux, uy)
      if (pxPorUnidad * this.mundoPorPixel() < 0.2) {
        // Vista desde arriba o abajo: la altura no se ve, solo el valor
        out += etiqueta(sumar(s2, 0, -1, 12), 0, texto)
      } else {
        ux /= pxPorUnidad
        uy /= pxPorUnidad
        let nx = -uy
        let ny = ux
        if (nx < 0) {
          nx = -nx
          ny = -ny
        }
        const k1 = s1.x * nx + s1.y * ny
        const k2 = s2.x * nx + s2.y * ny
        const base = Math.max(k1, k2) + 40
        const d1 = sumar(s1, nx, ny, base - k1)
        const d2 = sumar(s2, nx, ny, base - k2)
        out += linea(sumar(s1, nx, ny, 4), sumar(d1, nx, ny, 10))
        out += linea(sumar(s2, nx, ny, 4), sumar(d2, nx, ny, 10))
        out += linea(d1, d2)
        const dl = Math.hypot(d2.x - d1.x, d2.y - d1.y)
        if (dl > 22) {
          const ex = (d1.x - d2.x) / dl
          const ey = (d1.y - d2.y) / dl
          out += flecha(d1, ex, ey) + flecha(d2, -ex, -ey)
        }
        const ang = (Math.atan2(uy, ux) * 180) / Math.PI
        out += etiqueta(sumar({ x: (d1.x + d2.x) / 2, y: (d1.y + d2.y) / 2 }, nx, ny, -6), ang, texto)
      }
    }
    out += `<circle cx="${s1.x.toFixed(1)}" cy="${s1.y.toFixed(1)}" r="3"/><circle cx="${s2.x.toFixed(1)}" cy="${s2.y.toFixed(1)}" r="3"/>`
    return out + '</g>'
  }

  dibujar() {
    if (!this.sucio || !this.elemento.clientWidth) return
    this.sucio = false
    this.renderer.render(this.escena, this.camara)
    if (this.malla) this.dibujarCubo()
    this.dibujarCotas()
  }

  // ------------------------------------------------------------ eventos

  eventos() {
    const c = this.canvas
    let arrastre: Arrastre | null = null
    c.addEventListener('contextmenu', (e) => e.preventDefault())
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId)
      useEscaneo.getState().setActivo(this.lado)
      const cubo = this.malla && e.button === 0 ? this.tocaCubo(e) : null
      const modo = cubo ? 'cubo' : e.button === 0 ? (useEscaneo.getState().opciones.bloquearGiro ? 'mover' : 'girar') : 'mover'
      arrastre = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, boton: e.button, movido: false, modo, cubo }
    })
    c.addEventListener('pointermove', (e) => {
      const enCubo = this.malla && (!arrastre || arrastre.modo === 'cubo') ? this.tocaCubo(e) : null
      this.resaltarCubo(enCubo ? enCubo.cara : -1)
      this.elemento.classList.toggle('sobre-cubo', !!enCubo)
      if (enCubo && !arrastre) {
        this.cursor = null
        cursorEstado(null)
        this.pedirDibujo()
        return
      }
      if (this.malla) {
        this.cursor = this.puntoPlano(this.ndc(e))
        cursorEstado(this)
        if (useEscaneo.getState().herramienta !== 'nav') this.pedirDibujo()
      }
      if (!arrastre) return
      if (!arrastre.movido && Math.hypot(e.clientX - arrastre.x0, e.clientY - arrastre.y0) > 4) arrastre.movido = true
      if (arrastre.movido) {
        const dx = e.clientX - arrastre.x
        const dy = e.clientY - arrastre.y
        if (arrastre.modo === 'mover') this.mover(dx, dy)
        else this.girar(dx, dy)
      }
      arrastre.x = e.clientX
      arrastre.y = e.clientY
    })
    c.addEventListener('pointerup', (e) => {
      if (arrastre && !arrastre.movido && arrastre.boton === 0) {
        if (arrastre.modo === 'cubo') {
          if (arrastre.cubo?.dir) animarHacia(this, arrastre.cubo.dir)
        } else this.clic(e)
      }
      arrastre = null
    })
    c.addEventListener('pointerleave', () => {
      this.resaltarCubo(-1)
      this.cursor = null
      cursorEstado(null)
      this.pedirDibujo()
    })
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (!this.malla) return
        this.zoomEn(this.ndc(e), e.deltaY < 0 ? 1.15 : 1 / 1.15)
      },
      { passive: false },
    )
  }
}

// ---------------------------------------------------------------- dibujo SVG

type P2 = { x: number; y: number }
const sumar = (p: P2, dx: number, dy: number, k: number): P2 => ({ x: p.x + dx * k, y: p.y + dy * k })
const linea = (a: P2, b: P2) => `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`
function flecha(punta: P2, dx: number, dy: number) {
  const b = sumar(punta, dx, dy, -10)
  const p1 = sumar(b, -dy, dx, 3.5)
  const p2 = sumar(b, dy, -dx, 3.5)
  return `<polygon points="${punta.x.toFixed(1)},${punta.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}"/>`
}
const etiqueta = (p: P2, ang: number, texto: string) =>
  `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})">${texto}</text>`

// ---------------------------------------------------------------- los dos paneles

/** Paneles de cada pie: se crean una vez y siguen con sus escaneos al cambiar de vista. */
export const PANELES: Record<Pie, PanelPie | null> = { D: null, I: null }

export function panel(lado: Pie) {
  return (PANELES[lado] ??= new PanelPie(lado))
}

/**
 * Orden en pantalla: el pie izquierdo a la izquierda y el derecho a la derecha (no es la vista de
 * frente de un paciente: así cada archivo va al panel que se espera).
 */
export const ORDEN_PIES: Pie[] = ['I', 'D']

/** Pies visibles según el modo (1 pie o 2 pies). */
export function visibles() {
  const { modo, ladoUnico } = useEscaneo.getState().opciones
  return ORDEN_PIES.filter((l) => modo === 2 || l === ladoUnico).map(panel)
}
const cargados = () => visibles().filter((p) => p.malla)
const vinculadas = () => {
  const o = useEscaneo.getState().opciones
  return o.modo === 2 && o.vincular
}
/** Pies a los que afecta un cambio de vista hecho en P. */
export const afectados = (P: PanelPie) => (vinculadas() ? visibles() : [P])

export function pedirDibujoTodos() {
  for (const p of Object.values(PANELES)) p?.pedirDibujo()
}

/** Si las vistas están vinculadas, copia la orientación de P al otro pie (espejada si corresponde). */
function sincronizarDesde(P: PanelPie) {
  if (!vinculadas()) return
  for (const Q of Object.values(PANELES)) {
    if (!Q || Q === P) continue
    Q.camara.quaternion.copy(P.espejado() !== Q.espejado() ? quatEspejo(P.camara.quaternion) : P.camara.quaternion)
    Q.vista = nombreVista(Q)
    Q.actualizarCamara()
  }
}

/** Encuadra los pies indicados. Vinculados: misma escala para compararlos. */
export function encuadrar(paneles: PanelPie[] = visibles()) {
  const conModelo = paneles.filter((P) => P.malla && P.elemento.clientWidth)
  const medidas = new Map(conModelo.map((P) => [P, P.medirEncuadre()]))
  const comun = conModelo.length ? Math.max(...conModelo.map((P) => medidas.get(P)!.medio)) : 100
  for (const P of paneles) {
    if (P.malla) {
      P.radio = P.malla.geometry.boundingSphere!.radius
      P.objetivo.copy(medidas.get(P)?.centro ?? P.malla.geometry.boundingSphere!.center)
    }
    P.medioAlto = medidas.has(P) && !vinculadas() ? medidas.get(P)!.medio : comun
    P.distancia = P.radio * 4
    P.camara.far = P.radio * 10
    P.camara.zoom = 1
    P.redimensionar()
    P.actualizarCamara()
  }
}

/** Cambia la vista del pie activo (y del otro, si están vinculados). */
export function ponerVista(nombre: Vista, P: PanelPie = panel(useEscaneo.getState().activo)) {
  P.camara.quaternion.copy(orientacionVista(nombre, P))
  P.vista = nombre
  sincronizarDesde(P)
  encuadrar(afectados(P))
  actualizarPistas()
}

/** Giro suave hacia una vista (desde el cubo). */
let animacion: { t0: number; items: { P: PanelPie; desde: Quaternion; hacia: Quaternion }[] } | null = null
function animarHacia(P: PanelPie, dir: Vector3) {
  const q = quatVista(dir)
  animacion = {
    t0: performance.now(),
    items: afectados(P).map((Q) => ({
      P: Q,
      desde: Q.camara.quaternion.clone(),
      hacia: Q === P || P.espejado() === Q.espejado() ? q.clone() : quatEspejo(q),
    })),
  }
}
function pasoAnimacion(ahora: number) {
  if (!animacion) return
  const t = Math.min(1, (ahora - animacion.t0) / 280)
  const e = t * (2 - t)
  for (const it of animacion.items) {
    it.P.camara.quaternion.copy(it.desde).slerp(it.hacia, e)
    it.P.actualizarCamara()
  }
  if (t >= 1) {
    const paneles = animacion.items.map((it) => it.P)
    animacion = null
    for (const Q of paneles) Q.vista = nombreVista(Q)
    encuadrar(paneles)
    actualizarPistas()
  }
}

/** Texto de ayuda de la herramienta en cada panel. */
export function actualizarPistas() {
  const st = useEscaneo.getState()
  for (const P of Object.values(PANELES)) {
    if (!P) continue
    let h = ''
    if (st.herramienta === 'altura') h = 'Altura desde suelo: haz clic en el punto a medir.'
    else if (st.herramienta === 'vertical')
      h = P.pendiente ? 'Cota vertical: haz clic en el segundo punto (Esc cancela).' : 'Cota vertical: haz clic en el primer punto.'
    else if (st.herramienta === 'distancia')
      h = P.pendiente ? 'Distancia: haz clic en el segundo punto (Esc cancela).' : 'Distancia: haz clic en el primer punto.'
    if (h && P.vista !== 'interno' && P.vista !== 'externo' && st.herramienta !== 'distancia') h += ' Para el arco usa la vista de costado (cubo: INTERNO).'
    P.pista.textContent = h
    P.pista.style.display = h && P.malla ? '' : 'none'
  }
}

/** Altura del cursor sobre el suelo (barra de estado de la vista). */
export const CURSOR = { texto: '', alCambiar: null as null | ((t: string) => void) }
function cursorEstado(P: PanelPie | null) {
  const vertical = P && P.vista !== 'arriba' && P.vista !== 'abajo'
  const t = P && P.malla && P.cursor && vertical ? `${NOMBRE_PIE[P.lado]} · altura del cursor sobre el suelo: ${(P.cursor.z * P.escala()).toFixed(2)} mm` : ''
  if (t === CURSOR.texto) return
  CURSOR.texto = t
  CURSOR.alCambiar?.(t)
}

export function setHerramienta(h: Herramienta) {
  useEscaneo.getState().setHerramienta(h)
  cancelarPendiente()
  pedirDibujoTodos()
}

export function cancelarPendiente() {
  for (const P of Object.values(PANELES)) if (P?.pendiente) {
    P.pendiente = null
    P.pedirDibujo()
  }
  actualizarPistas()
}

// ---------------------------------------------------------------- arco automático

/** Mide el arco de los pies cargados; devuelve los pies donde no se pudo. */
export function arcoAutomatico() {
  const paneles = cargados()
  if (!paneles.length) {
    alert('Primero carga un archivo STL.')
    return
  }
  const fallidos: string[] = []
  const st = useEscaneo.getState()
  for (const P of paneles) {
    const res = buscarArco(P.malla!.geometry, P.escala())
    if (!res) {
      fallidos.push(NOMBRE_PIE[P.lado].toLowerCase())
      continue
    }
    const p = res.punto
    // Reemplaza la medición automática anterior de ese pie
    st.agregarMedida(P.lado, { tipo: 'altura', auto: true, a: [p.x, p.y, 0], b: [p.x, p.y, p.z] }, true)
    // Mira el pie desde el lado del arco para poder comprobar la cota
    P.camara.quaternion.copy(quatVista(new Vector3(0, res.lado, 0)))
    P.vista = nombreVista(P)
  }
  encuadrar(paneles)
  setHerramienta('nav')
  if (fallidos.length) alert(`No se pudo detectar el arco del ${fallidos.join(' ni del ')}. Mídelo a mano con “Altura desde suelo”.`)
}

// ---------------------------------------------------------------- abrir archivos

function leer(P: PanelPie, f: File) {
  if (!/\.stl$/i.test(f.name)) {
    alert(`"${f.name}" no es un archivo .stl`)
    return
  }
  const r = new FileReader()
  r.onload = () => P.cargar(r.result as ArrayBuffer, f.name)
  r.onerror = () => alert(`No se pudo leer "${f.name}".`)
  r.readAsArrayBuffer(f)
}

/** Pedido de confirmación de lados (lo muestra la interfaz). */
export const PREGUNTA_LADOS = {
  abrir: null as null | ((archivos: File[], sugeridos: (Pie | null)[]) => Promise<Pie[] | null>),
}

/**
 * Decide en qué pie va cada archivo. Con un lado indicado (botón "Abrir" del panel o soltar
 * sobre él) va directo; en modo 1 pie va al pie elegido; si no, se pregunta.
 */
export async function abrirArchivos(lista: FileList | File[], lado?: Pie) {
  const archivos = Array.from(lista).filter((f) => /\.stl$/i.test(f.name))
  if (!archivos.length) {
    alert('Elige un archivo con extensión .stl')
    return
  }
  if (archivos.length > 2) alert('Solo se pueden cargar dos pies; se usarán los dos primeros archivos.')
  const dos = archivos.slice(0, 2)
  const st = useEscaneo.getState()
  if (dos.length === 1 && lado) return leer(panel(lado), dos[0])
  if (dos.length === 1 && st.opciones.modo === 1) return leer(panel(st.opciones.ladoUnico), dos[0])

  let sugeridos = dos.map((f) => ladoPorNombre(f.name))
  if (dos.length === 1) {
    // Sin pista en el nombre: el primer panel libre (de izquierda a derecha)
    if (sugeridos[0] == null) sugeridos[0] = ORDEN_PIES.find((l) => !st.archivos[l]) ?? null
  } else if (sugeridos[0] == null || sugeridos[0] === sugeridos[1]) {
    sugeridos = sugeridos[1] != null && sugeridos[0] !== sugeridos[1] ? [sugeridos[1] === 'D' ? 'I' : 'D', sugeridos[1]] : [...ORDEN_PIES]
  } else {
    sugeridos[1] = sugeridos[0] === 'D' ? 'I' : 'D'
  }
  const lados = PREGUNTA_LADOS.abrir ? await PREGUNTA_LADOS.abrir(dos, sugeridos) : (sugeridos as Pie[])
  if (!lados) return
  if (st.opciones.modo === 1 && dos.length === 2) st.setOpciones({ modo: 2 })
  dos.forEach((f, k) => leer(panel(lados[k]), f))
}

// ---------------------------------------------------------------- dibujo continuo

let idCuadro = 0
let usuarios = 0
/** Dibuja los paneles mientras la vista está abierta. */
export function empezarDibujo() {
  if (usuarios++ > 0) return
  const ciclo = (ahora: number) => {
    pasoAnimacion(ahora)
    for (const P of Object.values(PANELES)) P?.dibujar()
    idCuadro = requestAnimationFrame(ciclo)
  }
  idCuadro = requestAnimationFrame(ciclo)
}
export function terminarDibujo() {
  if (--usuarios > 0) return
  cancelAnimationFrame(idCuadro)
}

// Cada cambio de medidas, selección, herramienta u opciones vuelve a dibujar las cotas
useEscaneo.subscribe((s, previo) => {
  if (s.opciones.cuadricula !== previo.opciones.cuadricula)
    for (const P of Object.values(PANELES)) if (P?.cuadricula) P.cuadricula.visible = s.opciones.cuadricula
  if (s.opciones.unidad !== previo.opciones.unidad) for (const P of Object.values(PANELES)) P?.armarCuadricula()
  pedirDibujoTodos()
})
