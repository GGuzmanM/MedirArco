import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Genera archivos de licencia (.lic) firmados con ECDSA P-256 para Medir Arco.
 * La llave privada (scripts/llave_privada.pem) NO se distribuye ni se sube a git.
 *
 * Uso:
 *   npm run generar-licencia -- --meses 3
 *   npm run generar-licencia -- --hasta 2027-03-15
 *   npm run generar-licencia -- --meses 6 --salida instalador/mi-licencia.lic
 */

const RUTA_PRIVADA = path.resolve('scripts', 'llave_privada.pem')
const RUTA_PUBLICA_JWK = path.resolve('scripts', 'llave_publica.jwk.json')

function asegurarLlaves() {
  if (fs.existsSync(RUTA_PRIVADA) && fs.existsSync(RUTA_PUBLICA_JWK)) {
    return fs.readFileSync(RUTA_PRIVADA, 'utf8')
  }
  fs.mkdirSync(path.dirname(RUTA_PRIVADA), { recursive: true })
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const privadaPem = privateKey.export({ type: 'pkcs8', format: 'pem' })
  const publicaJwk = publicKey.export({ format: 'jwk' })
  fs.writeFileSync(RUTA_PRIVADA, privadaPem, { mode: 0o600 })
  fs.writeFileSync(RUTA_PUBLICA_JWK, JSON.stringify(publicaJwk, null, 2) + '\n')
  return privadaPem
}

function sumarMeses(fecha, meses) {
  const y = fecha.getFullYear()
  const m = fecha.getMonth() + meses
  const d = fecha.getDate()
  const resultado = new Date(y, m, 1)
  const ultimoDia = new Date(resultado.getFullYear(), resultado.getMonth() + 1, 0).getDate()
  resultado.setDate(Math.min(d, ultimoDia))
  return resultado
}

function formatearIso(fecha) {
  const y = fecha.getFullYear()
  const m = String(fecha.getMonth() + 1).padStart(2, '0')
  const d = String(fecha.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parsearArgs(argv) {
  let meses = 3
  let hasta = null
  let salida = null
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--meses' && argv[i + 1]) meses = Number(argv[++i])
    else if (argv[i] === '--hasta' && argv[i + 1]) hasta = argv[++i]
    else if (argv[i] === '--salida' && argv[i + 1]) salida = argv[++i]
  }
  const emitida = formatearIso(new Date())
  let vence
  if (hasta) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hasta)) throw new Error('Formato de --hasta inválido. Usa YYYY-MM-DD.')
    vence = hasta
  } else {
    if (!Number.isInteger(meses) || meses <= 0) throw new Error('El valor de --meses debe ser un entero positivo.')
    vence = formatearIso(sumarMeses(new Date(), meses))
  }
  const rutaSalida = salida
    ? path.resolve(salida)
    : path.resolve('instalador', `MedirArco-licencia-${vence}.lic`)
  return { emitida, vence, rutaSalida }
}

export function crearObjetoLicencia(emitidaIso, venceIso, privadaPem) {
  const mensaje = `MEDIR-ARCO|v1|${emitidaIso}|${venceIso}`
  const firma = crypto.sign('sha256', Buffer.from(mensaje, 'utf8'), {
    key: privadaPem,
    dsaEncoding: 'ieee-p1363',
  })
  return {
    sistema: 'Medir Arco',
    version: 1,
    emitida: emitidaIso,
    vence: venceIso,
    firma: firma.toString('base64url'),
  }
}

// Solo ejecutar CLI cuando se invoca directamente
const esDirecto = process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts', 'generar_licencia.mjs')
if (esDirecto) {
  const privadaPem = asegurarLlaves()
  const { emitida, vence, rutaSalida } = parsearArgs(process.argv.slice(2))
  const licencia = crearObjetoLicencia(emitida, vence, privadaPem)
  fs.mkdirSync(path.dirname(rutaSalida), { recursive: true })
  fs.writeFileSync(rutaSalida, JSON.stringify(licencia, null, 2) + '\n', 'utf8')
  console.log('Emitida:', emitida)
  console.log('Vence:', vence)
  console.log('Archivo generado:', rutaSalida)
}
