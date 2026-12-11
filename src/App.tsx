import { VistaEscaneo } from './escaneo/VistaEscaneo'
import { PanelEscaneo } from './escaneo/PanelEscaneo'

function pantallaCompleta() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  else document.documentElement.requestFullscreen().catch(() => {})
}

/** Medir Arco: los escaneos 3D de cada pie a la izquierda y el panel de resultados a la derecha. */
export default function App() {
  return (
    <div className="flex h-full w-full flex-col gap-3 overflow-hidden p-4">
      <header className="flex items-start justify-between gap-3">
        <h1 className="tarjeta m-0 px-3.5 py-2 text-[13px] font-semibold tracking-tight">Medir Arco</h1>
        <button
          onClick={pantallaCompleta}
          title="Pantalla completa"
          className="tarjeta shrink-0 cursor-pointer px-3 py-2 text-[12.5px] font-medium text-suave hover:text-tinta"
        >
          Pantalla completa
        </button>
      </header>

      <main className="flex min-h-0 flex-1 items-start gap-3">
        <VistaEscaneo />
        <PanelEscaneo />
      </main>
    </div>
  )
}
