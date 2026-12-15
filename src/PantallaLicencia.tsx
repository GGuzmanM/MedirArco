import { useRef, useState, type DragEvent } from 'react'
import { activarArchivoLicencia, type ResultadoLicencia } from './licencia'

function LogoArco() {
  return (
    <svg viewBox="0 0 64 64" className="h-11 w-11 shrink-0" aria-hidden>
      <defs>
        <linearGradient id="arco-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4b8ce6" />
          <stop offset="100%" stopColor="#2f6bc4" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#arco-bg)" />
      <line x1="12" y1="43" x2="52" y2="43" stroke="#e8f0fb" strokeOpacity="0.6" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M32 30 L32 41 M29 33 L32 30 L35 33 M29 38 L32 41 L35 38" stroke="#e8f4ff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M12 43 L19 43 C24 43 27 28 32 28 C37 28 40 43 45 43 L52 43" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="32" cy="27.5" r="3.6" fill="#3f7fd9" stroke="#ffffff" strokeWidth="2.4" />
    </svg>
  )
}

function IconoArchivo() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7 text-acento" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <path d="M12 18v-6" />
      <path d="m9 15 3-3 3 3" />
    </svg>
  )
}

function mensajeErrorLicencia(res: ResultadoLicencia): string | null {
  if (res.estado === 'vencida') return `Esta licencia venció el ${res.venceTexto}. Solicita un nuevo archivo de licencia.`
  if (res.estado === 'reloj_alterado') return 'La fecha del equipo parece atrasada. Corrige el reloj de Windows e intenta de nuevo.'
  if (res.estado === 'invalida') return res.motivo
  return null
}

export function PantallaLicencia({
  estado,
  onActivada,
}: {
  estado: Exclude<ResultadoLicencia, { estado: 'activa' }>
  onActivada: (res: Extract<ResultadoLicencia, { estado: 'activa' }>) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verificando, setVerificando] = useState(false)

  const procesarArchivo = async (archivo: File | undefined) => {
    if (!archivo) return
    setError(null)
    setVerificando(true)
    const res = await activarArchivoLicencia(archivo)
    setVerificando(false)
    if (res.estado === 'activa') {
      onActivada(res)
    } else {
      setError(mensajeErrorLicencia(res))
    }
  }

  const alSoltar = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setArrastrando(false)
    void procesarArchivo(e.dataTransfer.files?.[0])
  }

  let titulo = 'Activación de licencia'
  let subtitulo = 'Sube el archivo de licencia (.lic) para activar Medir Arco en este equipo.'
  if (estado.estado === 'vencida') {
    titulo = 'Licencia vencida'
    subtitulo = `Tu licencia venció el ${estado.venceTexto}. Sube un nuevo archivo de licencia para continuar.`
  } else if (estado.estado === 'reloj_alterado') {
    titulo = 'Fecha del sistema incorrecta'
    subtitulo = 'Se detectó que el reloj de la computadora está atrasado. Corrige la fecha del equipo y vuelve a abrir el programa.'
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-fondo p-6">
      <div className="tarjeta w-full max-w-[450px] p-6">
        <div className="flex items-center gap-3.5">
          <LogoArco />
          <div>
            <h1 className="m-0 text-[18px] font-semibold tracking-tight text-tinta">Medir Arco</h1>
            <p className="m-0 text-[12.5px] text-suave">{titulo}</p>
          </div>
        </div>

        <p className="mt-4 mb-0 text-[13px] leading-relaxed text-tinta/90">{subtitulo}</p>

        {estado.estado !== 'reloj_alterado' && (
          <div className="mt-4 flex flex-col gap-3">
            <input
              ref={inputRef}
              type="file"
              accept=".lic,.json,.txt"
              hidden
              onChange={(e) => {
                void procesarArchivo(e.target.files?.[0])
                e.target.value = ''
              }}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setArrastrando(true)
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={alSoltar}
              onClick={() => !verificando && inputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-5 py-7 text-center transition-colors ${
                arrastrando
                  ? 'border-acento bg-acento-suave/70'
                  : 'border-linea bg-fondo/50 hover:border-acento/60 hover:bg-acento-suave/30'
              }`}
            >
              <IconoArchivo />
              <div className="text-[13px] font-medium text-tinta">
                {verificando ? 'Verificando licencia…' : 'Arrastra aquí el archivo de licencia'}
              </div>
              <div className="text-[11.5px] text-suave">o haz clic para buscarlo en tu computadora (.lic)</div>
              <span className="mt-1 inline-block rounded-xl bg-acento px-4 py-2 text-[12.5px] font-medium text-white shadow-xs">
                Seleccionar archivo de licencia
              </span>
            </div>

            {error && (
              <div className="rounded-xl border border-[#dc4f47]/30 bg-[#dc4f47]/8 px-3 py-2 text-[12px] text-[#b43630]">
                {error}
              </div>
            )}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-linea pt-3 text-[11.5px] text-suave">
          <span>Funciona 100 % sin internet</span>
          <span className="font-medium text-tinta/80">by: Don Carlos y Ernesto</span>
        </div>
      </div>
    </div>
  )
}

export function DialogoLicencia({
  licencia,
  onCerrar,
  onRenovada,
}: {
  licencia: Extract<ResultadoLicencia, { estado: 'activa' }>
  onCerrar: () => void
  onRenovada: (res: Extract<ResultadoLicencia, { estado: 'activa' }>) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [verificando, setVerificando] = useState(false)

  const procesarArchivo = async (archivo: File | undefined) => {
    if (!archivo) return
    setError(null)
    setVerificando(true)
    const res = await activarArchivoLicencia(archivo)
    setVerificando(false)
    if (res.estado === 'activa') {
      onRenovada(res)
      onCerrar()
    } else {
      setError(mensajeErrorLicencia(res))
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/25 p-4 backdrop-blur-[2px]"
      onClick={onCerrar}
    >
      <div className="tarjeta w-full max-w-[420px] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <LogoArco />
            <div>
              <h2 className="m-0 text-[15px] font-semibold text-tinta">Medir Arco</h2>
              <p className="m-0 text-[12px] text-suave">by: Don Carlos y Ernesto</p>
            </div>
          </div>
          <button
            onClick={onCerrar}
            title="Cerrar"
            className="cursor-pointer rounded-lg px-2 py-0.5 text-[18px] leading-none text-suave hover:bg-fondo hover:text-tinta"
          >
            ×
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-linea bg-fondo/50 p-3 text-[12.5px]">
          <div className="flex items-center justify-between">
            <span className="text-suave">Estado de licencia</span>
            <span className="rounded-full bg-[#2f9e66]/15 px-2 py-0.5 text-[11px] font-semibold text-[#1f7a4d]">
              Activa
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-suave">Emitida el</span>
            <span className="tabular-nums text-tinta">{licencia.emitidaTexto}</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-suave">Válida hasta</span>
            <b className="tabular-nums text-tinta">{licencia.venceTexto}</b>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-suave">Tiempo restante</span>
            <span className="tabular-nums text-tinta">
              {licencia.diasRestantes} {licencia.diasRestantes === 1 ? 'día' : 'días'}
            </span>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-[#dc4f47]/30 bg-[#dc4f47]/8 px-2.5 py-1.5 text-[11.5px] text-[#b43630]">
            {error}
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".lic,.json,.txt"
          hidden
          onChange={(e) => {
            void procesarArchivo(e.target.files?.[0])
            e.target.value = ''
          }}
        />

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            disabled={verificando}
            onClick={() => inputRef.current?.click()}
            className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-acento hover:bg-acento-suave disabled:opacity-50"
          >
            {verificando ? 'Verificando…' : 'Cargar nueva licencia (.lic)'}
          </button>
          <button
            onClick={onCerrar}
            className="cursor-pointer rounded-lg bg-fondo px-3.5 py-1.5 text-[12px] font-medium text-tinta hover:bg-linea"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
