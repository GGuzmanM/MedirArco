import { create } from 'zustand'
import type { Pie } from '../tipos'
import type { Grupo } from './medicion'

/**
 * Estado de Medir Arco (escaneos 3D del pie). Los escaneos y las medidas viven solo
 * en memoria: no se guarda nada del paciente. Solo las opciones de la herramienta (unidades,
 * vistas) quedan guardadas en esta computadora.
 */

export type Herramienta = 'nav' | 'altura' | 'vertical' | 'distancia'
export type TipoMedida = 'altura' | 'vertical' | 'distancia'
export type Punto3 = [number, number, number]

/** Medida sobre un escaneo (puntos en las unidades del archivo; Z vertical). */
export type Medida = { id: number; tipo: TipoMedida; auto: boolean; a: Punto3; b: Punto3 }

export type ArchivoPie = {
  nombre: string
  /** Largo × ancho × alto en mm. */
  tamMm: Punto3
  /** Piezas sueltas que se quitaron del escaneo. */
  quitadas: number
}

export type Unidad = '1' | '10' | '1000' | '25.4'
export type Opciones = {
  /** mm por unidad del archivo. */
  unidad: Unidad
  /** El pie derecho se ve desde el lado opuesto (así los dos muestran su arco interno). */
  espejo: boolean
  cuadricula: boolean
  bloquearGiro: boolean
  modo: 1 | 2
  ladoUnico: Pie
  vincular: boolean
}

const CLAVE = 'medirArco.opciones.v1'
const opcionesGuardadas = (): Opciones => {
  const base: Opciones = { unidad: '1', espejo: true, cuadricula: true, bloquearGiro: false, modo: 2, ladoUnico: 'I', vincular: false }
  try {
    return { ...base, ...(JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<Opciones>) }
  } catch {
    return base
  }
}

type EstadoEscaneo = {
  opciones: Opciones
  herramienta: Herramienta
  /** A propósito no se guarda: se marca para cada paciente. */
  grupo: Grupo | null
  archivos: Record<Pie, ArchivoPie | null>
  medidas: Record<Pie, Medida[]>
  seleccion: number | null
  /** Pie sobre el que actúan las vistas y el cubo (el último donde se hizo clic). */
  activo: Pie
  /** Número de la próxima medida. */
  siguiente: number

  setOpciones: (o: Partial<Opciones>) => void
  setHerramienta: (h: Herramienta) => void
  setGrupo: (g: Grupo) => void
  setArchivo: (lado: Pie, a: ArchivoPie | null) => void
  agregarMedida: (lado: Pie, m: Omit<Medida, 'id'>, reemplazarAuto?: boolean) => void
  borrarMedida: (id: number) => void
  borrarMedidasDe: (lado: Pie) => void
  borrarTodo: () => void
  deshacer: () => void
  seleccionar: (id: number | null) => void
  setActivo: (lado: Pie) => void
}

export const useEscaneo = create<EstadoEscaneo>()((set) => ({
  opciones: opcionesGuardadas(),
  herramienta: 'altura',
  grupo: null,
  archivos: { D: null, I: null },
  medidas: { D: [], I: [] },
  seleccion: null,
  activo: 'D',
  siguiente: 1,

  setOpciones: (o) =>
    set((s) => {
      const opciones = { ...s.opciones, ...o }
      try {
        localStorage.setItem(CLAVE, JSON.stringify(opciones))
      } catch {
        // sin almacenamiento: las opciones duran hasta cerrar
      }
      return { opciones }
    }),
  setHerramienta: (herramienta) => set({ herramienta }),
  setGrupo: (grupo) => set({ grupo }),
  setArchivo: (lado, a) =>
    set((s) => ({
      archivos: { ...s.archivos, [lado]: a },
      medidas: { ...s.medidas, [lado]: [] },
      seleccion: s.medidas[lado].some((m) => m.id === s.seleccion) ? null : s.seleccion,
    })),
  agregarMedida: (lado, m, reemplazarAuto = false) =>
    set((s) => {
      const id = s.siguiente
      const previas = reemplazarAuto ? s.medidas[lado].filter((x) => !x.auto) : s.medidas[lado]
      return { medidas: { ...s.medidas, [lado]: [...previas, { ...m, id }] }, seleccion: id, siguiente: id + 1 }
    }),
  borrarMedida: (id) =>
    set((s) => ({
      medidas: { D: s.medidas.D.filter((m) => m.id !== id), I: s.medidas.I.filter((m) => m.id !== id) },
      seleccion: s.seleccion === id ? null : s.seleccion,
    })),
  borrarMedidasDe: (lado) => set((s) => ({ medidas: { ...s.medidas, [lado]: [] } })),
  borrarTodo: () => set({ medidas: { D: [], I: [] }, seleccion: null }),
  deshacer: () =>
    set((s) => {
      const todas = [...s.medidas.D, ...s.medidas.I]
      if (!todas.length) return s
      const ultima = Math.max(...todas.map((m) => m.id))
      return {
        medidas: { D: s.medidas.D.filter((m) => m.id !== ultima), I: s.medidas.I.filter((m) => m.id !== ultima) },
        seleccion: s.seleccion === ultima ? null : s.seleccion,
      }
    }),
  seleccionar: (seleccion) => set({ seleccion }),
  setActivo: (activo) => set({ activo }),
}))

/** mm por unidad del archivo. */
export const escalaMm = (o: Opciones) => parseFloat(o.unidad) || 1

/** Valor de una medida en mm. */
export function valorMm(m: Medida, escala: number) {
  const d =
    m.tipo === 'distancia'
      ? Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2])
      : Math.abs(m.b[2] - m.a[2])
  return d * escala
}
