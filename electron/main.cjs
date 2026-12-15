const { app, BrowserWindow, Menu, protocol } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const ESQUEMA = 'medir-arco'
const DIST_DIR = path.join(__dirname, '..', 'dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: ESQUEMA,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
])

let ventanaPrincipal = null

function registrarProtocoloLocal() {
  protocol.handle(ESQUEMA, async (request) => {
    const url = new URL(request.url)
    let rutaRelativa = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    if (!rutaRelativa) rutaRelativa = 'index.html'

    const rutaCompleta = path.resolve(DIST_DIR, rutaRelativa)
    const raizConSep = DIST_DIR.endsWith(path.sep) ? DIST_DIR : DIST_DIR + path.sep
    if (rutaCompleta !== DIST_DIR && !rutaCompleta.startsWith(raizConSep)) {
      return new Response('Acceso denegado', { status: 403 })
    }

    try {
      const datos = await fs.promises.readFile(rutaCompleta)
      const ext = path.extname(rutaCompleta).toLowerCase()
      return new Response(datos, {
        status: 200,
        headers: { 'content-type': MIME[ext] || 'application/octet-stream' },
      })
    } catch {
      return new Response('No encontrado', { status: 404 })
    }
  })
}

function crearVentana() {
  const rutaIcono = path.join(__dirname, '..', 'build', 'icon.ico')
  const ventana = new BrowserWindow({
    title: 'Medir Arco',
    width: 1360,
    height: 840,
    minWidth: 980,
    minHeight: 620,
    show: false,
    backgroundColor: '#eeedea',
    icon: fs.existsSync(rutaIcono) ? rutaIcono : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  // Quitar la barra de menú de Electron para no interferir con la vista ni atajos
  Menu.setApplicationMenu(null)

  // Impedir ventanas externas o navegación fuera de la aplicación local
  ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  ventana.webContents.on('will-navigate', (evento, url) => {
    if (!url.startsWith(`${ESQUEMA}://`)) evento.preventDefault()
  })

  // Permitir F11 para alternar pantalla completa
  ventana.webContents.on('before-input-event', (evento, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      ventana.setFullScreen(!ventana.isFullScreen())
      evento.preventDefault()
    }
  })

  ventana.once('ready-to-show', () => {
    ventana.maximize()
    ventana.show()
  })

  ventana.on('closed', () => {
    ventanaPrincipal = null
  })

  ventanaPrincipal = ventana

  const urlDev = process.env.VITE_DEV_SERVER_URL
  if (urlDev) {
    ventana.loadURL(urlDev)
  } else {
    ventana.loadURL(`${ESQUEMA}://app/index.html`)
  }
}

const unicaInstancia = app.requestSingleInstanceLock()
if (!unicaInstancia) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!ventanaPrincipal) return
    if (ventanaPrincipal.isMinimized()) ventanaPrincipal.restore()
    ventanaPrincipal.focus()
  })

  app.whenReady().then(() => {
    registrarProtocoloLocal()
    crearVentana()
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
