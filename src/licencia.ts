/**
 * Verificación offline de archivos de licencia (.lic) de Medir Arco firmados con ECDSA P-256.
 * Solo la llave pública vive en la aplicación; la privada permanece en el equipo de desarrollo.
 * En el equipo solo se guarda el contenido de la licencia y la última fecha vista (ningún dato del paciente).
 */

const CLAVE_STORAGE = 'medirArco.licencia.v2'
const TOLERANCIA_RELOJ_MS = 24 * 60 * 60 * 1000
const MS_DIA = 24 * 60 * 60 * 1000
const TAM_MAX_LICENCIA = 16 * 1024

const LLAVE_PUBLICA_JWK: JsonWebKey = {
  kty: 'EC',
  crv: 'P-256',
  x: 'c55TLsQnXhO8wnVKWf845GWVEMvtVGoUFsRC-nHWFZw',
  y: 'Nr2qlFjXkNo64TFdkoE9Msf_RKS78V2xv2jEnrs-z5g',
}

interface ArchivoLicencia {
  sistema: string
  version: number
  emitida: string
  vence: string
  firma: string
}

export type ResultadoLicencia =
  | { estado: 'activa'; contenido: string; emitidaTexto: string; venceIso: string; venceTexto: string; diasRestantes: number }
  | { estado: 'vencida'; venceIso: string; venceTexto: string }
  | { estado: 'reloj_alterado'; venceTexto?: string }
  | { estado: 'invalida'; motivo: string }
  | { estado: 'sin_licencia' }

interface RegistroGuardado {
  contenido: string
  ultimoUso: number
}

let promesaLlave: Promise<CryptoKey> | null = null

function obtenerLlavePublica(): Promise<CryptoKey> {
  if (!promesaLlave) {
    promesaLlave = crypto.subtle.importKey(
      'jwk',
      LLAVE_PUBLICA_JWK,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    )
  }
  return promesaLlave
}

function decodificarBase64Url(texto: string): Uint8Array<ArrayBuffer> | null {
  try {
    const base64 = texto.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (texto.length % 4)) % 4)
    const binario = atob(base64)
    const buffer = new ArrayBuffer(binario.length)
    const bytes = new Uint8Array(buffer)
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

export function formatearFechaEs(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

function parsearFechaIso(iso: string, finDelDia: boolean): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  const y = Number(match[1])
  const m = Number(match[2])
  const d = Number(match[3])
  const fecha = finDelDia ? new Date(y, m - 1, d, 23, 59, 59, 999) : new Date(y, m - 1, d, 0, 0, 0, 0)
  if (fecha.getFullYear() !== y || fecha.getMonth() !== m - 1 || fecha.getDate() !== d) return null
  return fecha
}

function leerRegistro(): RegistroGuardado | null {
  try {
    const bruto = localStorage.getItem(CLAVE_STORAGE)
    if (!bruto) return null
    const parsed = JSON.parse(bruto) as Partial<RegistroGuardado>
    if (typeof parsed.contenido !== 'string') return null
    return {
      contenido: parsed.contenido,
      ultimoUso: typeof parsed.ultimoUso === 'number' && Number.isFinite(parsed.ultimoUso) ? parsed.ultimoUso : 0,
    }
  } catch {
    return null
  }
}

function guardarRegistro(reg: RegistroGuardado) {
  try {
    localStorage.setItem(CLAVE_STORAGE, JSON.stringify(reg))
  } catch {
    // Si el almacenamiento no está disponible, se continúa en memoria
  }
}

export async function verificarContenidoLicencia(contenidoTexto: string, ultimoUsoPrevio = 0): Promise<ResultadoLicencia> {
  let datos: Partial<ArchivoLicencia>
  try {
    datos = JSON.parse(contenidoTexto.trim()) as Partial<ArchivoLicencia>
  } catch {
    return { estado: 'invalida', motivo: 'El archivo seleccionado no es una licencia válida de Medir Arco.' }
  }

  if (
    datos.sistema !== 'Medir Arco' ||
    datos.version !== 1 ||
    typeof datos.emitida !== 'string' ||
    typeof datos.vence !== 'string' ||
    typeof datos.firma !== 'string'
  ) {
    return { estado: 'invalida', motivo: 'El formato del archivo de licencia no es válido.' }
  }

  const inicioEmitida = parsearFechaIso(datos.emitida, false)
  const finVence = parsearFechaIso(datos.vence, true)
  if (!inicioEmitida || !finVence) {
    return { estado: 'invalida', motivo: 'Las fechas del archivo de licencia no son válidas.' }
  }

  const firma = decodificarBase64Url(datos.firma)
  if (!firma || firma.length !== 64) {
    return { estado: 'invalida', motivo: 'La firma del archivo de licencia está dañada.' }
  }

  const mensaje = new TextEncoder().encode(`MEDIR-ARCO|v1|${datos.emitida}|${datos.vence}`)

  let valida = false
  try {
    const llave = await obtenerLlavePublica()
    valida = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, llave, firma, mensaje)
  } catch {
    return { estado: 'invalida', motivo: 'No se pudo verificar la firma criptográfica.' }
  }

  if (!valida) {
    return { estado: 'invalida', motivo: 'El archivo de licencia no es auténtico o fue modificado.' }
  }

  const emitidaTexto = formatearFechaEs(datos.emitida)
  const venceTexto = formatearFechaEs(datos.vence)
  const ahora = Date.now()

  if ((ultimoUsoPrevio > 0 && ahora + TOLERANCIA_RELOJ_MS < ultimoUsoPrevio) || ahora + TOLERANCIA_RELOJ_MS < inicioEmitida.getTime()) {
    return { estado: 'reloj_alterado', venceTexto }
  }

  const fechaEfectiva = Math.max(ahora, ultimoUsoPrevio)
  if (fechaEfectiva > finVence.getTime()) {
    return { estado: 'vencida', venceIso: datos.vence, venceTexto }
  }

  const diasRestantes = Math.max(1, Math.ceil((finVence.getTime() - fechaEfectiva) / MS_DIA))
  const contenidoCanonico = JSON.stringify({
    sistema: datos.sistema,
    version: datos.version,
    emitida: datos.emitida,
    vence: datos.vence,
    firma: datos.firma,
  })
  return {
    estado: 'activa',
    contenido: contenidoCanonico,
    emitidaTexto,
    venceIso: datos.vence,
    venceTexto,
    diasRestantes,
  }
}

export async function cargarLicenciaGuardada(): Promise<ResultadoLicencia> {
  const reg = leerRegistro()
  if (!reg) return { estado: 'sin_licencia' }

  const resultado = await verificarContenidoLicencia(reg.contenido, reg.ultimoUso)
  if (resultado.estado === 'activa') {
    const nuevoUso = Math.max(reg.ultimoUso, Date.now())
    if (nuevoUso !== reg.ultimoUso) guardarRegistro({ contenido: resultado.contenido, ultimoUso: nuevoUso })
  }
  return resultado
}

export async function activarArchivoLicencia(archivo: File): Promise<ResultadoLicencia> {
  if (archivo.size === 0 || archivo.size > TAM_MAX_LICENCIA) {
    return { estado: 'invalida', motivo: 'El archivo seleccionado no parece ser un archivo de licencia (.lic).' }
  }
  let texto: string
  try {
    texto = await archivo.text()
  } catch {
    return { estado: 'invalida', motivo: 'No se pudo leer el archivo seleccionado.' }
  }
  const regPrevio = leerRegistro()
  const ultimoUso = regPrevio?.ultimoUso ?? 0
  const resultado = await verificarContenidoLicencia(texto, ultimoUso)
  if (resultado.estado === 'activa') {
    guardarRegistro({ contenido: resultado.contenido, ultimoUso: Math.max(ultimoUso, Date.now()) })
  }
  return resultado
}
