import { useEffect, useRef, useState } from 'react'
import type { Pie } from '../tipos'
import { useEscaneo } from './estado'
import { NOMBRE_PIE, ORDEN_PIES, PREGUNTA_LADOS } from './paneles'

type Pedido = { archivos: File[]; lados: (Pie | null)[]; responder: (l: Pie[] | null) => void }

/** Al abrir dos archivos (o uno sin lado claro): ¿de qué pie es cada archivo? */
export function DialogoLados() {
  const [pedido, setPedido] = useState<Pedido | null>(null)
  const dialogo = useRef<HTMLDialogElement>(null)
  const archivos = useEscaneo((s) => s.archivos)

  useEffect(() => {
    PREGUNTA_LADOS.abrir = (lista, sugeridos) =>
      new Promise((responder) => setPedido({ archivos: lista, lados: sugeridos, responder }))
    return () => {
      PREGUNTA_LADOS.abrir = null
    }
  }, [])

  useEffect(() => {
    const d = dialogo.current
    if (!d) return
    if (pedido && !d.open) d.showModal()
    if (!pedido && d.open) d.close()
  }, [pedido])

  const terminar = (lados: Pie[] | null) => {
    pedido?.responder(lados)
    setPedido(null)
  }
  const elegir = (k: number, lado: Pie) => {
    if (!pedido) return
    const lados = pedido.lados.slice()
    lados[k] = lado
    // Con dos archivos, el otro pasa al otro pie
    if (pedido.archivos.length === 2) lados[1 - k] = lado === 'D' ? 'I' : 'D'
    setPedido({ ...pedido, lados })
  }

  return (
    <dialog
      ref={dialogo}
      onCancel={(e) => {
        e.preventDefault()
        terminar(null)
      }}
      className="m-auto w-[min(440px,calc(100vw-32px))] rounded-2xl border border-linea bg-tarjeta p-5 text-tinta shadow-[0_20px_60px_rgb(40_30_20/0.25)] backdrop:bg-[rgb(40_30_20/0.25)]"
    >
      {pedido && (
        <>
          <h3 className="m-0 text-[15px] font-semibold">¿De qué pie es cada archivo?</h3>
          <p className="mt-1 mb-3 text-[12.5px] text-suave">Revisa la sugerencia y confirma.</p>
          {pedido.archivos.map((f, k) => {
            const lado = pedido.lados[k]
            const ocupado = lado ? archivos[lado] : null
            return (
              <div key={k} className="flex flex-col gap-1.5 border-t border-linea py-2.5">
                <div className="truncate text-[12.5px] font-semibold" title={f.name}>
                  {f.name}
                </div>
                <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-fondo p-0.5">
                  {ORDEN_PIES.map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => elegir(k, l)}
                      className={`cursor-pointer rounded-lg px-2 py-1.5 text-[12.5px] font-medium ${
                        lado === l ? 'bg-tarjeta text-tinta shadow-[0_1px_3px_rgb(40_30_20/0.12)]' : 'text-suave hover:text-tinta'
                      }`}
                    >
                      {NOMBRE_PIE[l]}
                    </button>
                  ))}
                </div>
                <div className="min-h-4 text-[11.5px] text-[#c46a1f]">
                  {ocupado ? `Reemplaza al archivo actual del ${NOMBRE_PIE[lado!].toLowerCase()} (${ocupado.nombre}).` : ''}
                </div>
              </div>
            )
          })}
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => terminar(null)} className="cursor-pointer rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-suave hover:bg-fondo hover:text-tinta">
              Cancelar
            </button>
            <button
              type="button"
              disabled={pedido.lados.some((l) => l == null)}
              onClick={() => terminar(pedido.lados as Pie[])}
              className="cursor-pointer rounded-lg bg-acento px-3 py-1.5 text-[12.5px] font-medium text-white disabled:cursor-default disabled:opacity-40"
            >
              Cargar
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
