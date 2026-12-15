import { useEffect, useState } from 'react'
import { VistaEscaneo } from './escaneo/VistaEscaneo'
import { PanelEscaneo } from './escaneo/PanelEscaneo'
import { cargarLicenciaGuardada, type ResultadoLicencia } from './licencia'
import { DialogoLicencia, PantallaLicencia } from './PantallaLicencia'

function pantallaCompleta() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  else document.documentElement.requestFullscreen().catch(() => {})
}

/** Medir Arco: los escaneos 3D de cada pie a la izquierda y el panel de resultados a la derecha. */
export default function App() {
  const [licencia, setLicencia] = useState<ResultadoLicencia | null>(null)
  const [verLicencia, setVerLicencia] = useState(false)

  useEffect(() => {
    let activo = true
    const revisar = () => {
      void cargarLicenciaGuardada().then((res) => {
        if (activo) setLicencia(res)
      })
    }
    revisar()
    const timer = window.setInterval(revisar, 10 * 60 * 1000)
    return () => {
      activo = false
      window.clearInterval(timer)
    }
  }, [])

  if (!licencia) {
    return <div className="h-full w-full bg-fondo" />
  }

  if (licencia.estado !== 'activa') {
    return <PantallaLicencia estado={licencia} onActivada={setLicencia} />
  }

  const porVencer = licencia.diasRestantes <= 10

  return (
    <div className="flex h-full w-full flex-col gap-3 overflow-hidden p-4">
      <header className="flex items-start justify-between gap-3">
        <div className="tarjeta flex items-baseline gap-2 px-3.5 py-2">
          <h1 className="m-0 text-[13px] font-semibold tracking-tight">Medir Arco</h1>
          <span className="text-[11.5px] text-suave">· by: Don Carlos y Ernesto</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setVerLicencia(true)}
            title="Información de licencia y créditos"
            className={`tarjeta shrink-0 cursor-pointer px-3 py-2 text-[12px] font-medium transition-colors ${
              porVencer ? 'text-[#c46a1f] hover:text-[#9a4f10]' : 'text-suave hover:text-tinta'
            }`}
          >
            Licencia · hasta {licencia.venceTexto}
          </button>
          <button
            onClick={pantallaCompleta}
            title="Pantalla completa"
            className="tarjeta shrink-0 cursor-pointer px-3 py-2 text-[12.5px] font-medium text-suave hover:text-tinta"
          >
            Pantalla completa
          </button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 items-start gap-3">
        <VistaEscaneo />
        <PanelEscaneo />
      </main>

      {verLicencia && (
        <DialogoLicencia
          licencia={licencia}
          onCerrar={() => setVerLicencia(false)}
          onRenovada={setLicencia}
        />
      )}
    </div>
  )
}
