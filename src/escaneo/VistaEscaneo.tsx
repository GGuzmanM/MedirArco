import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Pie } from '../tipos'
import { useEscaneo, type Herramienta } from './estado'
import {
  abrirArchivos,
  actualizarPistas,
  arcoAutomatico,
  cancelarPendiente,
  CURSOR,
  empezarDibujo,
  encuadrar,
  NOMBRE_PIE,
  ORDEN_PIES,
  ORDEN_VISTAS,
  panel,
  ponerVista,
  setHerramienta,
  terminarDibujo,
  visibles,
} from './paneles'
import { DialogoLados } from './DialogoLados'

/**
 * Zona de trabajo de Medir Arco: la barra de herramientas y los escaneos 3D del pie (STL), uno
 * por lado. El resultado de cada pie se lee en el panel derecho (PanelEscaneo).
 */

const HERRAMIENTAS: { valor: Herramienta; texto: string; atajo: string }[] = [
  { valor: 'nav', texto: 'Navegar', atajo: 'N' },
  { valor: 'altura', texto: 'Altura desde suelo', atajo: 'A' },
  { valor: 'vertical', texto: 'Cota vertical', atajo: 'V' },
  { valor: 'distancia', texto: 'Distancia', atajo: 'D' },
]

function Boton({
  activo,
  onClick,
  children,
  titulo,
  principal,
  deshabilitado,
}: {
  activo?: boolean
  onClick: () => void
  children: ReactNode
  titulo?: string
  principal?: boolean
  deshabilitado?: boolean
}) {
  return (
    <button
      onClick={onClick}
      title={titulo}
      disabled={deshabilitado}
      aria-pressed={activo}
      className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors disabled:cursor-default disabled:opacity-40 ${
        principal
          ? 'bg-acento text-white hover:brightness-105'
          : activo
            ? 'bg-acento-suave text-tinta'
            : 'text-suave hover:bg-fondo hover:text-tinta'
      }`}
    >
      {children}
    </button>
  )
}

const Tecla = ({ t }: { t: string }) => (
  <kbd className="rounded border border-linea px-1 font-mono text-[10px] text-suave">{t}</kbd>
)

function BarraEscaneo() {
  const opciones = useEscaneo((s) => s.opciones)
  const setOpciones = useEscaneo((s) => s.setOpciones)
  const herramienta = useEscaneo((s) => s.herramienta)
  const hayMedidas = useEscaneo((s) => s.medidas.D.length + s.medidas.I.length > 0)
  const deshacer = useEscaneo((s) => s.deshacer)
  const borrarTodo = useEscaneo((s) => s.borrarTodo)
  const archivo = useRef<HTMLInputElement>(null)
  const separador = <span className="mx-1 h-5 w-px shrink-0 bg-linea" aria-hidden />

  const cambiarModo = (modo: 1 | 2) => {
    setOpciones({ modo })
    requestAnimationFrame(() => encuadrar())
  }

  return (
    <div className="tarjeta flex flex-wrap items-center gap-1 p-1.5">
      <Boton principal onClick={() => archivo.current?.click()} titulo="Puedes elegir los dos archivos a la vez">
        Abrir STL
      </Boton>
      <input
        ref={archivo}
        type="file"
        accept=".stl"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void abrirArchivos(e.target.files)
          e.target.value = ''
        }}
      />
      {separador}
      <Boton activo={opciones.modo === 1} onClick={() => cambiarModo(1)}>
        1 pie
      </Boton>
      <Boton activo={opciones.modo === 2} onClick={() => cambiarModo(2)}>
        2 pies
      </Boton>
      {opciones.modo === 1 ? (
        ORDEN_PIES.map((l) => (
          <Boton
            key={l}
            activo={opciones.ladoUnico === l}
            onClick={() => {
              setOpciones({ ladoUnico: l })
              useEscaneo.getState().setActivo(l)
              cancelarPendiente()
              requestAnimationFrame(() => encuadrar())
            }}
          >
            {l === 'I' ? 'Izquierdo' : 'Derecho'}
          </Boton>
        ))
      ) : (
        <Boton
          activo={opciones.vincular}
          titulo="Si está activo, mover, girar o cambiar la vista de un pie mueve también el otro"
          onClick={() => {
            setOpciones({ vincular: !opciones.vincular })
            requestAnimationFrame(() => encuadrar())
          }}
        >
          {opciones.vincular ? 'Vistas vinculadas' : 'Vincular vistas'}
        </Boton>
      )}
      {separador}
      {HERRAMIENTAS.map((h) => (
        <Boton key={h.valor} activo={herramienta === h.valor} onClick={() => setHerramienta(h.valor)}>
          {h.texto}
          <Tecla t={h.atajo} />
        </Boton>
      ))}
      {separador}
      <Boton onClick={arcoAutomatico} titulo="Busca el punto más alto del arco interno y mide su altura sobre el suelo">
        <span className="font-semibold text-acento">Arco automático</span>
        <Tecla t="M" />
      </Boton>
      {separador}
      <Boton onClick={deshacer} deshabilitado={!hayMedidas} titulo="Ctrl+Z">
        Deshacer
      </Boton>
      <Boton
        onClick={() => {
          if (confirm('¿Borrar todas las medidas?')) borrarTodo()
        }}
        deshabilitado={!hayMedidas}
      >
        Borrar todo
      </Boton>
      <Boton onClick={() => encuadrar()} titulo="F">
        Encuadrar
      </Boton>
    </div>
  )
}

/** Un pie: encabezado con sus acciones, la vista 3D (la pone PanelPie) y sus medidas generales. */
function PanelLado({ lado }: { lado: Pie }) {
  const archivo = useEscaneo((s) => s.archivos[lado])
  const activo = useEscaneo((s) => s.activo === lado && s.opciones.modo === 2 && !s.opciones.vincular)
  const contenedor = useRef<HTMLDivElement>(null)
  const elegir = useRef<HTMLInputElement>(null)
  const [arrastrando, setArrastrando] = useState(false)

  useEffect(() => {
    const p = panel(lado)
    contenedor.current!.appendChild(p.elemento)
    p.redimensionar()
    actualizarPistas()
    return () => p.elemento.remove()
  }, [lado])

  const transformar = (fn: Parameters<ReturnType<typeof panel>['transformar']>[0]) => panel(lado).transformar(fn)

  return (
    <section
      className={`tarjeta relative flex min-h-0 min-w-0 flex-col overflow-hidden ${activo ? 'ring-2 ring-acento/60' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setArrastrando(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setArrastrando(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setArrastrando(false)
        const f = e.dataTransfer.files
        if (f.length) void abrirArchivos(f, f.length === 1 ? lado : undefined)
      }}
    >
      <header className="flex min-w-0 items-center gap-1.5 border-b border-linea px-3 py-1.5">
        <span className="shrink-0 text-[12.5px] font-semibold text-tinta">
          {NOMBRE_PIE[lado]} · {lado}
        </span>
        <span className="min-w-0 flex-1 truncate text-[11.5px] text-suave" title={archivo?.nombre}>
          {archivo?.nombre}
        </span>
        <input
          ref={elegir}
          type="file"
          accept=".stl"
          hidden
          onChange={(e) => {
            if (e.target.files?.length) void abrirArchivos(e.target.files, lado)
            e.target.value = ''
          }}
        />
        <Boton onClick={() => elegir.current?.click()}>Abrir</Boton>
        {archivo && (
          <>
            <Boton onClick={() => transformar((g) => g.rotateZ(Math.PI / 2))} titulo="Gira el pie 90° sobre el suelo">
              Girar 90°
            </Boton>
            <Boton onClick={() => transformar((g) => g.rotateX(Math.PI))} titulo="Pone el modelo de cabeza (si la planta quedó arriba)">
              Voltear
            </Boton>
            <Boton onClick={() => transformar((g) => g.rotateX(Math.PI / 2))} titulo="Si el escáner usa otro eje como vertical">
              Cambiar eje
            </Boton>
            <Boton
              onClick={() => {
                if (confirm(`¿Quitar el ${NOMBRE_PIE[lado].toLowerCase()}?`)) panel(lado).quitar()
              }}
              titulo="Quitar este pie"
            >
              ✕
            </Boton>
          </>
        )}
      </header>
      <div ref={contenedor} className="relative min-h-0 flex-1">
        {(!archivo || arrastrando) && (
          <div
            className={`pointer-events-none absolute inset-4 z-10 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-3 text-center text-[13px] ${
              arrastrando ? 'border-acento bg-acento-suave/70 text-tinta' : 'border-linea text-suave'
            }`}
          >
            <strong className="text-[15px] font-semibold text-tinta">
              Arrastra aquí el archivo STL del {NOMBRE_PIE[lado].toLowerCase()}
            </strong>
            <span>o usa el botón “Abrir”</span>
          </div>
        )}
      </div>
      <footer className="min-h-[28px] border-t border-linea px-3 py-1.5 text-[11.5px] text-suave tabular-nums">
        {archivo && (
          <>
            Largo × Ancho × Alto:{' '}
            <b className="font-semibold text-tinta">
              {archivo.tamMm.map((v) => v.toFixed(1)).join(' × ')} mm
            </b>
            {archivo.quitadas > 0 && ` · se quitaron ${archivo.quitadas} pieza${archivo.quitadas > 1 ? 's' : ''} suelta${archivo.quitadas > 1 ? 's' : ''} del escaneo`}
          </>
        )}
      </footer>
    </section>
  )
}

function BarraEstado() {
  const [texto, setTexto] = useState(CURSOR.texto)
  useEffect(() => {
    CURSOR.alCambiar = setTexto
    return () => {
      CURSOR.alCambiar = null
    }
  }, [])
  return <div className="h-4 px-1 text-[11.5px] text-suave tabular-nums">{texto}</div>
}

/** Atajos del medidor: vistas 1–7, herramientas, arco automático, deshacer. */
function useAtajosEscaneo() {
  useEffect(() => {
    const alTecla = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches?.('input, select, textarea')) return
      if (document.querySelector('dialog[open]')) return
      const k = e.key.toLowerCase()
      const st = useEscaneo.getState()
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault()
        st.deshacer()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (k >= '1' && k <= '7') ponerVista(ORDEN_VISTAS[+k - 1])
      else if (k === 'n') setHerramienta('nav')
      else if (k === 'a') setHerramienta('altura')
      else if (k === 'v') setHerramienta('vertical')
      else if (k === 'd') setHerramienta('distancia')
      else if (k === 'm') arcoAutomatico()
      else if (k === 'f') encuadrar()
      else if (k === 'escape') cancelarPendiente()
      else if ((k === 'delete' || k === 'backspace') && st.seleccion != null) st.borrarMedida(st.seleccion)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', alTecla)
    return () => window.removeEventListener('keydown', alTecla)
  }, [])
}

export function VistaEscaneo() {
  const modo = useEscaneo((s) => s.opciones.modo)
  const ladoUnico = useEscaneo((s) => s.opciones.ladoUnico)
  const midiendo = useEscaneo((s) => s.herramienta !== 'nav')
  useAtajosEscaneo()
  useEffect(() => {
    empezarDibujo()
    // Al entrar: los paneles ya tienen tamaño en el siguiente cuadro
    const id = requestAnimationFrame(() => encuadrar(visibles()))
    return () => {
      cancelAnimationFrame(id)
      terminarDibujo()
    }
  }, [])
  const lados: Pie[] = modo === 2 ? ORDEN_PIES : [ladoUnico]

  return (
    <div className={`pointer-events-auto flex min-h-0 min-w-0 flex-1 flex-col gap-2 self-stretch ${midiendo ? 'escaneo-midiendo' : ''}`}>
      <BarraEscaneo />
      <div className={`grid min-h-0 flex-1 gap-3 ${lados.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {lados.map((l) => (
          <PanelLado key={l} lado={l} />
        ))}
      </div>
      <BarraEstado />
      <DialogoLados />
    </div>
  )
}
