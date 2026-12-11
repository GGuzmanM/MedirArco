# Progreso de Medir Arco

## De dónde viene
- Nació como el Medidor de Arco de Pie (v9), un programa aparte. Después se llevó al Visor de Pisada como la
  pestaña "Medir arco", con el estilo del visor.
- El 11/12/2026 se separó del visor a este repositorio, sin su historial (el historial anterior quedó en el
  repositorio del visor, carpeta `src/escaneo/`). El código de medición pasó sin cambios.

## Qué tiene
- Abrir STL (uno o dos, con diálogo de lado; reconoce "Dcha/Izda" y otras pistas en el nombre), 1 o 2 pies,
  vincular vistas, Navegar / Altura desde suelo / Cota vertical / Distancia, Arco automático (M), deshacer,
  encuadrar, girar 90°, voltear, cambiar eje, grupos de edad, resultado con índice y tipo, tabla de rangos,
  opciones (unidades, espejo, suelo, bloquear rotación), "Nuevo paciente".
- Nada del paciente se guarda: los escaneos y las medidas viven en memoria; solo las opciones quedan en el
  navegador.
- Supone dedos hacia +X y Z vertical (como Podoscan); con otra orientación, usar Girar / Voltear / Cambiar eje.
- Los escaneos de Podoscan son una superficie abierta (solo la planta): se dibujan las dos caras.
- El cubo nombra los costados INTERNO (el del arco) y EXTERNO. Atajos: 1 interno, 2 externo, 3 frontal,
  4 posterior, 5 superior, 6 inferior, 7 isométrica.

## Cómo se mide el arco (src/escaneo/medicion.ts)
1. Cuadrícula vista desde abajo con la altura más baja del escaneo en cada celda (la planta).
2. Tramo central del apoyo: del 30 % al 70 % del largo que toca el suelo.
3. Lado interno: el lado cuya planta está más levantada en ese tramo.
4. En cada corte, la planta más alta de ese lado, con una mediana de 5 cortes para ignorar picos.
Índice del arco = altura ÷ largo del pie × 100. Los límites por grupo de edad están en `GRUPOS`.

## Qué cambió al separarlo del visor (11/12/2026)
- Proyecto propio: `package.json`, `index.html`, `src/main.tsx`, `src/App.tsx` (título y pantalla completa),
  `src/index.css` (el tema del visor y los estilos de la vista 3D), `src/tipos.ts` (lado del pie, tipos de pie con
  nombre y color; antes venían del visor).
- Se quitó el botón "Ver en el modelo 3D": llevaba el tipo de cada pie al modelo del visor. Ahora el tipo se lee
  aquí y se elige a mano en el visor (misma escala, mismos nombres).
- Las opciones guardadas cambiaron de clave (`medirArco.opciones.v1`): la primera vez arrancan con los valores
  de fábrica.
- Puertos propios: 5180 (desarrollo) y 4180 (versión compilada), para abrirlo junto al visor.
- Escaneos de prueba que se generan con `npm run escaneos-prueba` y regla en `.gitignore` para que ningún `.stl`
  entre al repositorio.

## Probado
- Antes de separarlo (dentro del visor), con escaneos reales de Podoscan: la medición da lo mismo que el Medidor
  de Arco de Pie original (18,20 mm derecho, 19,76 mm izquierdo). Esos escaneos son de pacientes y no se copiaron.
- Al separarlo (11/12/2026), con los dos escaneos de prueba, comparando el visor de antes con este programa en
  desarrollo: dan exactamente lo mismo en tamaño del pie (250 × 96 × 70 mm), pieza suelta quitada, arco
  automático (15,69 mm y 7,84 mm), vista elegida, clasificación y tabla de rangos en los seis grupos de edad, y
  cambio de unidades.
- La versión compilada (`npm run build` + `npm run preview`), manejada por la pantalla en Edge sin ventana:
  "Abrir STL" con dos archivos (el diálogo sugiere bien el lado por "Dcha" / "Izda"), "Abrir" de cada pie con los
  archivos de `npm run escaneos-prueba`, soltar un archivo sobre un panel, Arco automático, grupo Adulto (igual
  que el visor), atajo A y clic sobre el pie (altura desde el suelo), cota vertical, distancia, Ctrl+Z, Supr,
  vista superior (5), clic en el cubo de vistas, Girar 90° / Voltear / Cambiar eje, vincular vistas, las casillas
  de opciones (se guardan y vuelven), 1 pie / 2 pies y "Nuevo paciente". Consola sin errores ni avisos. En la
  computadora solo queda guardada la clave de opciones.
- Comparado archivo por archivo con el visor: `stl.ts` es idéntico; `medicion.ts` y `paneles.ts` solo cambian en
  la línea de importación y en comentarios.
- Dato que ya era así dentro del visor: con el escaneo girado 180° el arco automático del pie de prueba izquierdo
  da 15,67 mm en vez de 15,69 mm (la cuadrícula de medición cae en otro sitio).
- No se probó: la pantalla completa, cómo se ve la opción espejo, ni escaneos reales después de separarlo.

## Pendiente
- Validación clínica de los rangos del índice (`GRUPOS`): son valores propuestos.
- Programa de escritorio: dentro del visor, Medir arco se entregaba en el instalador del Visor de Pisada. Este
  repositorio todavía no tiene instalador propio; hoy se abre como página web (`npm run dev` o `npm run preview`).
