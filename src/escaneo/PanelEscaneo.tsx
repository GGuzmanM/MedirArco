import type { ReactNode } from 'react'
import { INFO_TIPO, type Pie, type TipoPie } from '../tipos'
import { escalaMm, useEscaneo, valorMm, type Medida, type Unidad } from './estado'
import { CLASES, clasificar, GRUPOS, ORDEN_GRUPOS, rangoClase, type Grupo } from './medicion'
import { NOMBRE_PIE, ORDEN_PIES, PANELES, panel } from './paneles'

/**
 * Panel de Medir Arco: grupo del paciente, resultado de cada pie (altura del arco, índice y tipo
 * de pie), medidas, tabla de rangos y opciones. El tipo de pie usa la misma escala que el Visor
 * de Pisada (plano G3 a cavo G3): allí se elige a mano el que sale aquí.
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

function Insignia({ tipo, largo }: { tipo: TipoPie; largo?: boolean }) {
  const info = INFO_TIPO[tipo]
  return (
    <span
      className="inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide"
      style={{ color: info.color, background: `color-mix(in srgb, ${info.color} 14%, transparent)` }}
    >
      {largo ? info.nombre.toUpperCase() : info.corto}
    </span>
  )
}

/** Barra de colores con la posición del índice (más alto = más cavo). */
function BarraIndice({ grupo, indice, k }: { grupo: Grupo; indice: number; k: number }) {
  const c = GRUPOS[grupo].cortes
  const max = c[5] + 3
  const limites = [0, ...c, max]
  const pos = Math.min(100, Math.max(0, (indice / max) * 100))
  return (
    <div className="mt-2">
      <div className="relative flex h-2 rounded-full">
        {CLASES.map((t, n) => (
          <div
            key={t}
            title={INFO_TIPO[t].nombre}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${((limites[n + 1] - limites[n]) / max) * 100}%`, background: INFO_TIPO[t].color, opacity: n === k ? 1 : 0.4 }}
          />
        ))}
        <div className="absolute -top-1 h-4 w-[3px] -translate-x-1/2 rounded-sm bg-tinta shadow-[0_0_0_2px_white]" style={{ left: `${pos}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-suave">
        <span>Plano</span>
        <span>Neutro</span>
        <span>Cavo</span>
      </div>
    </div>
  )
}

/** Medida de altura con la que se clasifica cada pie: la elegida, o la última. */
function medidaDeAltura(medidas: Medida[], seleccion: number | null) {
  const alturas = medidas.filter((m) => m.tipo !== 'distancia')
  return alturas.find((m) => m.id === seleccion) ?? alturas[alturas.length - 1] ?? null
}

/** Clasificación de un pie (o null si falta archivo, medida o grupo). */
export function resultadoPie(lado: Pie) {
  const s = useEscaneo.getState()
  const archivo = s.archivos[lado]
  const m = medidaDeAltura(s.medidas[lado], s.seleccion)
  if (!archivo || !m || !s.grupo) return null
  return clasificar(s.grupo, valorMm(m, escalaMm(s.opciones)), archivo.tamMm[0])
}

function TarjetaResultado({ lado }: { lado: Pie }) {
  const archivo = useEscaneo((s) => s.archivos[lado])
  const medidas = useEscaneo((s) => s.medidas[lado])
  const seleccion = useEscaneo((s) => s.seleccion)
  const grupo = useEscaneo((s) => s.grupo)
  const escala = useEscaneo((s) => escalaMm(s.opciones))
  const m = medidaDeAltura(medidas, seleccion)
  let cuerpo: ReactNode
  if (!archivo) cuerpo = <div className="text-[12.5px] text-suave">Sin archivo cargado.</div>
  else if (!m) cuerpo = <div className="text-[12.5px] text-suave">Sin medida de altura. Usa “Arco automático” o “Altura desde suelo”.</div>
  else {
    const valor = valorMm(m, escala)
    const c = grupo ? clasificar(grupo, valor, archivo.tamMm[0]) : null
    cuerpo = (
      <>
        <div className="text-[11.5px] text-suave">
          #{medidas.indexOf(m) + 1} · {m.auto ? <span className="font-medium text-acento">Arco automático</span> : NOMBRE_MEDIDA[m.tipo]}
        </div>
        <div className="text-[24px] leading-tight font-bold tabular-nums">
          {fmt(valor)} <small className="text-[13px] font-medium text-suave">mm</small>
        </div>
        {!c ? (
          <span className="mt-1 inline-block rounded-full bg-fondo px-2 py-0.5 text-[11px] text-suave">Marca el grupo del paciente para clasificar</span>
        ) : (
          <>
            <div className="text-[12px] text-suave tabular-nums">
              Índice del arco: <b className="text-tinta">{c.indice.toFixed(1)} %</b> · largo {archivo.tamMm[0].toFixed(0)} mm
            </div>
            <div className="mt-1">
              <Insignia tipo={c.tipo} largo />
            </div>
            <BarraIndice grupo={grupo!} indice={c.indice} k={c.k} />
            {GRUPOS[grupo!].pequeno && (c.k === 1 || c.k === 2) && (
              <div className="mt-1.5 text-[11.5px] text-suave">
                En niños pequeños, un pie plano leve suele ser fisiológico (el arco termina de formarse hacia los 6–8 años).
              </div>
            )}
          </>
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

function Resultados() {
  const modo = useEscaneo((s) => s.opciones.modo)
  const ladoUnico = useEscaneo((s) => s.opciones.ladoUnico)
  const medidas = useEscaneo((s) => s.medidas)
  const seleccion = useEscaneo((s) => s.seleccion)
  const escala = useEscaneo((s) => escalaMm(s.opciones))
  // Mismo orden que los paneles: izquierdo, derecho
  const lados: Pie[] = modo === 2 ? ORDEN_PIES : [ladoUnico]
  const mD = medidaDeAltura(medidas.D, seleccion)
  const mI = medidaDeAltura(medidas.I, seleccion)

  return (
    <div className="flex flex-col gap-2">
      {lados.map((l) => (
        <TarjetaResultado key={l} lado={l} />
      ))}
      {modo === 2 && mD && mI && (
        <div className="rounded-xl border border-linea px-3 py-2 text-[12.5px]">
          Diferencia I − D:{' '}
          <b className="tabular-nums">
            {valorMm(mI, escala) - valorMm(mD, escala) >= 0 ? '+' : ''}
            {fmt(valorMm(mI, escala) - valorMm(mD, escala))} mm
          </b>
        </div>
      )}
    </div>
  )
}

function ListaMedidas() {
  const medidas = useEscaneo((s) => s.medidas)
  const seleccion = useEscaneo((s) => s.seleccion)
  const grupo = useEscaneo((s) => s.grupo)
  const archivos = useEscaneo((s) => s.archivos)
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
            {medidas[l].map((m, k) => {
              const v = valorMm(m, escala)
              const archivo = archivos[l]
              const c = m.tipo !== 'distancia' && grupo && archivo ? clasificar(grupo, v, archivo.tamMm[0]) : null
              return (
                <li
                  key={m.id}
                  onClick={() => seleccionar(m.id)}
                  className={`grid cursor-pointer grid-cols-[1fr_auto_auto] items-center gap-2 rounded-lg border px-2 py-1 ${
                    m.id === seleccion ? 'border-[#e8842a]' : 'border-transparent bg-fondo/60 hover:border-linea'
                  }`}
                >
                  <div>
                    <div className="text-[11px] text-suave">
                      #{k + 1} · {m.auto ? <span className="text-acento">Arco automático</span> : NOMBRE_MEDIDA[m.tipo]}
                    </div>
                    <div className="text-[12.5px] font-semibold tabular-nums">{fmt(v)} mm</div>
                  </div>
                  {c ? <Insignia tipo={c.tipo} /> : <span />}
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
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function TablaRangos() {
  const grupo = useEscaneo((s) => s.grupo)
  const activo = useEscaneo((s) => s.activo)
  const archivos = useEscaneo((s) => s.archivos)
  // La fila marcada sigue a la medida elegida
  useEscaneo((s) => s.medidas)
  useEscaneo((s) => s.seleccion)
  if (!grupo) return <p className="mt-2 mb-0 text-[12px] text-suave">Marca el grupo del paciente para ver sus rangos.</p>
  const lado = archivos[activo] ? activo : archivos.D ? 'D' : archivos.I ? 'I' : null
  const largo = lado ? archivos[lado]!.tamMm[0] : null
  const res = lado ? resultadoPie(lado) : null
  const pct = ([a, b]: [number | null, number | null]) => (a == null ? `< ${b}` : b == null ? `> ${a}` : `${a} – ${b}`) + ' %'
  const mm = ([a, b]: [number | null, number | null]) => {
    const f = (v: number) => ((v * largo!) / 100).toFixed(1)
    return a == null ? `< ${f(b!)}` : b == null ? `> ${f(a)}` : `${f(a)} – ${f(b!)}`
  }
  return (
    <>
      <table className="mt-2 w-full border-collapse text-[11.5px] tabular-nums">
        <thead>
          <tr className="text-left text-suave">
            <th className="border-b border-linea px-1 py-1 font-semibold">{GRUPOS[grupo].nombre}</th>
            <th className="border-b border-linea px-1 py-1 font-semibold">Índice</th>
            {largo && <th className="border-b border-linea px-1 py-1 font-semibold">mm*</th>}
          </tr>
        </thead>
        <tbody>
          {CLASES.map((t, k) => (
            <tr key={t} style={res?.k === k ? { background: `color-mix(in srgb, ${INFO_TIPO[t].color} 12%, transparent)` } : undefined}>
              <td className="border-b border-linea/60 px-1 py-1 font-semibold" style={{ color: INFO_TIPO[t].color }}>
                {INFO_TIPO[t].corto}
              </td>
              <td className="border-b border-linea/60 px-1 py-1">{pct(rangoClase(grupo, k))}</td>
              {largo && <td className="border-b border-linea/60 px-1 py-1">{mm(rangoClase(grupo, k))}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {largo && lado && (
        <p className="mt-1 mb-0 text-[10.5px] text-suave">
          * Para el {NOMBRE_PIE[lado].toLowerCase()} (largo {largo.toFixed(1)} mm).
        </p>
      )}
      <p className="mt-1 mb-0 text-[10.5px] text-[#c46a1f]">Valores propuestos, pendientes de validación clínica. Escaneo de pie (con carga).</p>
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
  const hayMedidas = useEscaneo((s) => s.medidas.D.length + s.medidas.I.length > 0)
  const falta = !grupo && hayMedidas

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
                  : falta
                    ? 'border-[#e8842a]/70 bg-fondo/40 hover:border-[#e8842a]'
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
              el arco; si no, bórrala y mide a mano con “Altura desde suelo”.
            </li>
            <li>
              <b className="text-tinta">Esc</b> cancela, <b className="text-tinta">Supr</b> borra la medida elegida, <b className="text-tinta">Ctrl+Z</b>{' '}
              deshace.
            </li>
            <li>
              <b className="text-tinta">Clasificación:</b> índice del arco = altura del arco ÷ largo del pie × 100, según el grupo del paciente.
              Supone un escaneo de pie (con carga).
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
