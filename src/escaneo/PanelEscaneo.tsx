import { useMemo, type ReactNode } from 'react'
import type { Pie } from '../tipos'
import { escalaMm, useEscaneo, valorMm, type Medida, type Unidad } from './estado'
import { archIndex, CLASES_AI, clasificarAI, CORTES_AI, GRUPOS, INFO_AI, ORDEN_GRUPOS, type TipoAI } from './medicion'
import { NOMBRE_PIE, ORDEN_PIES, PANELES, panel } from './paneles'

/**
 * Panel de Medir Arco: grupo del paciente, resultado de cada pie (Arch Index de la huella y tipo
 * de pie según Cavanagh y Rodgers: cavo, normal o plano), medidas, tabla de rangos y opciones.
 */

const NOMBRE_MEDIDA: Record<Medida['tipo'], string> = { altura: 'Altura desde suelo', vertical: 'Cota vertical', distancia: 'Distancia' }
const fmt = (v: number) => v.toFixed(2)

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="titulo-seccion">{titulo}</h2>
      {children}
    </section>
  )
}

function Insignia({ tipo, largo }: { tipo: TipoAI; largo?: boolean }) {
  const info = INFO_AI[tipo]
  return (
    <span
      className="inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide"
      style={{ color: info.color, background: `color-mix(in srgb, ${info.color} 14%, transparent)` }}
    >
      {largo ? info.nombre.toUpperCase() : info.corto}
    </span>
  )
}

/** Escala de la barra del Arch Index (0 a 0,40). */
const MAX_AI = 0.4

/** Barra de colores con la posición del índice (más bajo = más cavo, más alto = más plano). */
function BarraIndice({ indice, k }: { indice: number; k: number }) {
  const limites = [0, ...CORTES_AI, MAX_AI]
  const pos = Math.min(100, Math.max(0, (indice / MAX_AI) * 100))
  return (
    <div className="mt-2">
      <div className="relative flex h-2 rounded-full">
        {CLASES_AI.map((t, n) => (
          <div
            key={t}
            title={`${INFO_AI[t].nombre} (${INFO_AI[t].rango})`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${((limites[n + 1] - limites[n]) / MAX_AI) * 100}%`, background: INFO_AI[t].color, opacity: n === k ? 1 : 0.4 }}
          />
        ))}
        <div className="absolute -top-1 h-4 w-[3px] -translate-x-1/2 rounded-sm bg-tinta shadow-[0_0_0_2px_white]" style={{ left: `${pos}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-suave">
        <span>Cavo</span>
        <span>Normal</span>
        <span>Plano</span>
      </div>
    </div>
  )
}

/** Arch Index de la huella de un pie (o null si no hay archivo o no se detecta la huella). */
function useArchIndex(lado: Pie) {
  const archivo = useEscaneo((s) => s.archivos[lado])
  const escala = useEscaneo((s) => escalaMm(s.opciones))
  // Se recalcula al cargar, girar o cambiar unidades (setArchivo crea un objeto nuevo)
  return useMemo(() => {
    const malla = PANELES[lado]?.malla
    return archivo && malla ? archIndex(malla.geometry, escala) : null
  }, [archivo, escala, lado])
}

const fmtAI = (v: number) => v.toFixed(3).replace('.', ',')
const cm2 = (mm2: number) => (mm2 / 100).toFixed(1).replace('.', ',')

function TarjetaResultado({ lado }: { lado: Pie }) {
  const archivo = useEscaneo((s) => s.archivos[lado])
  const grupo = useEscaneo((s) => s.grupo)
  const ai = useArchIndex(lado)
  let cuerpo: ReactNode
  if (!archivo) cuerpo = <div className="text-[12.5px] text-suave">Sin archivo cargado.</div>
  else if (!ai)
    cuerpo = (
      <div className="text-[12.5px] text-suave">
        No se detectó la huella (planta a 2 mm del suelo o menos). Revisa la orientación y las unidades del archivo.
      </div>
    )
  else {
    const c = clasificarAI(ai.indice)
    const total = ai.areas[0] + ai.areas[1] + ai.areas[2]
    cuerpo = (
      <>
        <div className="text-[11.5px] text-suave">Arch Index (Cavanagh)</div>
        <div className="text-[24px] leading-tight font-bold tabular-nums">{fmtAI(ai.indice)}</div>
        <div className="mt-1">
          <Insignia tipo={c.tipo} largo />
        </div>
        <BarraIndice indice={ai.indice} k={c.k} />
        <div className="mt-1.5 grid grid-cols-3 gap-1 text-center text-[11px] text-suave tabular-nums">
          <div>
            Talón
            <br />
            <b className="text-tinta">{cm2(ai.areas[0])} cm²</b>
          </div>
          <div>
            Mediopié
            <br />
            <b className="text-tinta">{cm2(ai.areas[1])} cm²</b>
          </div>
          <div>
            Antepié
            <br />
            <b className="text-tinta">{cm2(ai.areas[2])} cm²</b>
          </div>
        </div>
        <div className="mt-1 text-[11px] text-suave tabular-nums">
          Huella sin dedos: {cm2(total)} cm² · largo {ai.largoMm.toFixed(0)} mm
          {ai.dedosMm2 > 0 && <> · dedos quitados {cm2(ai.dedosMm2)} cm²</>}
        </div>
        {ai.dedoGordo?.levantado && (
          <div className="mt-1.5 rounded-lg border border-[#e8842a]/60 bg-[#e8842a]/10 px-2 py-1.5 text-[11.5px] text-tinta">
            <b>Dedo gordo levantado (Windlass)</b> · {ai.dedoGordo.alturaMm.toFixed(0)} mm del suelo. Al levantarlo sube el arco: el Arch
            Index tiende a subestimar el pie plano. Para clasificar, usa un escaneo con el pie apoyado normal.
          </div>
        )}
        {grupo && grupo !== 'adulto' && grupo !== 'mayor' && (
          <div className="mt-1.5 text-[11.5px] text-suave">
            Los cortes de Cavanagh se estudiaron en adultos.
            {GRUPOS[grupo].pequeno && ' En niños pequeños un pie plano suele ser fisiológico (el arco termina de formarse hacia los 6–8 años).'}
          </div>
        )}
      </>
    )
  }
  return (
    <div className="rounded-xl border border-linea bg-fondo/40 px-3 py-2.5">
      <div className="text-[12.5px] font-semibold">
        {NOMBRE_PIE[lado]} · {lado}
      </div>
      {cuerpo}
    </div>
  )
}

function DiferenciaAI() {
  const D = useArchIndex('D')
  const I = useArchIndex('I')
  if (!D || !I) return null
  const d = I.indice - D.indice
  return (
    <div className="rounded-xl border border-linea px-3 py-2 text-[12.5px]">
      Diferencia de Arch Index I − D:{' '}
      <b className="tabular-nums">
        {d >= 0 ? '+' : ''}
        {fmtAI(d)}
      </b>
    </div>
  )
}

function Resultados() {
  const modo = useEscaneo((s) => s.opciones.modo)
  const ladoUnico = useEscaneo((s) => s.opciones.ladoUnico)
  // Mismo orden que los paneles: izquierdo, derecho
  const lados: Pie[] = modo === 2 ? ORDEN_PIES : [ladoUnico]
  return (
    <div className="flex flex-col gap-2">
      {lados.map((l) => (
        <TarjetaResultado key={l} lado={l} />
      ))}
      {modo === 2 && <DiferenciaAI />}
    </div>
  )
}

function ListaMedidas() {
  const medidas = useEscaneo((s) => s.medidas)
  const seleccion = useEscaneo((s) => s.seleccion)
  const escala = useEscaneo((s) => escalaMm(s.opciones))
  const seleccionar = useEscaneo((s) => s.seleccionar)
  const borrar = useEscaneo((s) => s.borrarMedida)
  const lados = ORDEN_PIES.filter((l) => medidas[l].length)
  if (!lados.length) return <p className="m-0 text-[12.5px] text-suave">Elige una herramienta y haz clic sobre el modelo.</p>
  return (
    <div className="flex flex-col gap-2">
      {lados.map((l) => (
        <div key={l}>
          <h3 className="m-0 mb-1 text-[11.5px] font-semibold text-suave">{NOMBRE_PIE[l]}</h3>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {medidas[l].map((m, k) => (
              <li
                key={m.id}
                onClick={() => seleccionar(m.id)}
                className={`grid cursor-pointer grid-cols-[1fr_auto] items-center gap-2 rounded-lg border px-2 py-1 ${
                  m.id === seleccion ? 'border-[#e8842a]' : 'border-transparent bg-fondo/60 hover:border-linea'
                }`}
              >
                <div>
                  <div className="text-[11px] text-suave">
                    #{k + 1} · {m.auto ? <span className="text-acento">Arco automático</span> : NOMBRE_MEDIDA[m.tipo]}
                  </div>
                  <div className="text-[12.5px] font-semibold tabular-nums">{fmt(valorMm(m, escala))} mm</div>
                </div>
                <button
                  title="Borrar"
                  onClick={(e) => {
                    e.stopPropagation()
                    borrar(m.id)
                  }}
                  className="cursor-pointer px-1 text-[16px] text-suave hover:text-[#dc4f47]"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

function TablaRangos() {
  const activo = useEscaneo((s) => s.activo)
  const archivos = useEscaneo((s) => s.archivos)
  const lado: Pie = archivos[activo] ? activo : archivos.D ? 'D' : 'I'
  const ai = useArchIndex(lado)
  const res = ai ? clasificarAI(ai.indice) : null
  return (
    <>
      <table className="mt-2 w-full border-collapse text-[11.5px] tabular-nums">
        <thead>
          <tr className="text-left text-suave">
            <th className="border-b border-linea px-1 py-1 font-semibold">Tipo</th>
            <th className="border-b border-linea px-1 py-1 font-semibold">Arch Index</th>
          </tr>
        </thead>
        <tbody>
          {CLASES_AI.map((t, k) => (
            <tr key={t} style={res?.k === k ? { background: `color-mix(in srgb, ${INFO_AI[t].color} 12%, transparent)` } : undefined}>
              <td className="border-b border-linea/60 px-1 py-1 font-semibold" style={{ color: INFO_AI[t].color }}>
                {INFO_AI[t].nombre}
              </td>
              <td className="border-b border-linea/60 px-1 py-1">{INFO_AI[t].rango}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 mb-0 text-[10.5px] text-suave">
        Cavanagh y Rodgers (1987). Mismos cortes para todas las edades. Escaneo de pie (con carga).
      </p>
    </>
  )
}

function Casilla({ texto, activo, onChange }: { texto: string; activo: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-[12px] text-tinta">
      <input type="checkbox" checked={activo} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 accent-[var(--color-acento)]" />
      {texto}
    </label>
  )
}

export function PanelEscaneo() {
  const grupo = useEscaneo((s) => s.grupo)
  const setGrupo = useEscaneo((s) => s.setGrupo)
  const opciones = useEscaneo((s) => s.opciones)
  const setOpciones = useEscaneo((s) => s.setOpciones)

  const nuevoPaciente = () => {
    if (!confirm('¿Empezar con un paciente nuevo? Se quitan los escaneos y las medidas.')) return
    for (const lado of ORDEN_PIES) PANELES[lado]?.quitar()
    useEscaneo.setState({ grupo: null, seleccion: null, medidas: { D: [], I: [] } })
  }

  return (
    <aside className="tarjeta flex max-h-full w-[300px] shrink-0 flex-col gap-4 overflow-y-auto p-4 [scrollbar-width:thin]">
      <Seccion titulo="Paciente">
        <div role="radiogroup" aria-label="Grupo del paciente" className="grid grid-cols-2 gap-1.5">
          {ORDEN_GRUPOS.map((g) => (
            <button
              key={g}
              role="radio"
              aria-checked={grupo === g}
              onClick={() => setGrupo(g)}
              className={`flex cursor-pointer flex-col items-start rounded-[10px] border px-2.5 py-1.5 text-left transition-colors ${
                grupo === g
                  ? 'border-acento bg-acento-suave'
                  : 'border-linea bg-fondo/40 hover:border-suave/50'
              }`}
            >
              <b className="text-[12.5px] font-semibold">{GRUPOS[g].titulo}</b>
              <small className="text-[11px] text-suave">{GRUPOS[g].edad}</small>
            </button>
          ))}
        </div>
      </Seccion>

      <Seccion titulo="Resultado">
        <Resultados />
      </Seccion>

      <Seccion titulo="Medidas">
        <ListaMedidas />
      </Seccion>

      <section>
        <details>
          <summary className="titulo-seccion cursor-pointer">Tabla de rangos</summary>
          <TablaRangos />
        </details>
      </section>

      <Seccion titulo="Opciones">
        <label className="grid grid-cols-[1fr_96px] items-center gap-2 text-[12px]">
          Unidades del archivo
          <select
            value={opciones.unidad}
            onChange={(e) => setOpciones({ unidad: e.target.value as Unidad })}
            className="rounded-md border border-linea bg-tarjeta px-1.5 py-1 text-[12px]"
          >
            <option value="1">mm</option>
            <option value="10">cm</option>
            <option value="1000">m</option>
            <option value="25.4">pulgadas</option>
          </select>
        </label>
        <Casilla
          texto="Ver el pie derecho desde el lado opuesto (para ver su arco interno)"
          activo={opciones.espejo}
          onChange={(espejo) => {
            setOpciones({ espejo })
            panel('D').vistaInicial()
          }}
        />
        <Casilla texto="Mostrar suelo (cuadros de 1 cm)" activo={opciones.cuadricula} onChange={(cuadricula) => setOpciones({ cuadricula })} />
        <Casilla texto="Bloquear rotación (arrastrar = mover)" activo={opciones.bloquearGiro} onChange={(bloquearGiro) => setOpciones({ bloquearGiro })} />
        <button
          onClick={nuevoPaciente}
          className="mt-1 cursor-pointer rounded-[10px] bg-fondo px-3 py-2 text-[12.5px] font-medium text-tinta transition-colors hover:bg-linea"
        >
          Nuevo paciente
        </button>
      </Seccion>

      <section>
        <details>
          <summary className="titulo-seccion cursor-pointer">Ayuda</summary>
          <ul className="mt-2 mb-0 flex flex-col gap-1 pl-4 text-[12px] text-suave">
            <li>
              <b className="text-tinta">Cargar:</b> “Abrir” de cada pie o arrastra el archivo encima. Con “Abrir STL” puedes elegir los dos y se
              pregunta de qué pie es cada uno.
            </li>
            <li>
              <b className="text-tinta">Cubo de vistas</b> (arriba a la derecha de cada pie): clic en una cara, arista o esquina para ir a esa vista.
            </li>
            <li>
              <b className="text-tinta">Vistas:</b> 1 interno (arco), 2 externo, 3 frontal, 4 posterior, 5 superior, 6 inferior, 7 isométrica.
            </li>
            <li>
              <b className="text-tinta">Rotar:</b> arrastrar con clic izquierdo. <b className="text-tinta">Mover:</b> clic derecho o rueda presionada.{' '}
              <b className="text-tinta">Zoom:</b> rueda (acerca hacia el cursor).
            </li>
            <li>
              <b className="text-tinta">Arco automático (M):</b> busca el punto más alto de la planta del arco interno. Revisa que la cota quede en
              el arco; si no, bórrala y mide a mano con “Altura desde suelo”. La altura es un dato aparte: no cambia la clasificación.
            </li>
            <li>
              <b className="text-tinta">Esc</b> cancela, <b className="text-tinta">Supr</b> borra la medida elegida, <b className="text-tinta">Ctrl+Z</b>{' '}
              deshace.
            </li>
            <li>
              <b className="text-tinta">Clasificación:</b> Arch Index (Cavanagh y Rodgers) = área del tercio medio de la huella ÷ área de
              la huella sin dedos. Cavo ≤ 0,21, normal 0,21–0,26, plano ≥ 0,26. La huella es la planta a 2 mm del suelo o menos; supone
              un escaneo de pie (con carga) y con los dedos apoyados: si el dedo gordo está levantado (Windlass) aparece un aviso.
            </li>
          </ul>
        </details>
      </section>

      <footer className="border-t border-linea pt-2.5 text-center text-[11px] text-suave">
        Medir Arco · by: Don Carlos y Ernesto
      </footer>
    </aside>
  )
}
