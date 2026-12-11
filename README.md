# Medir Arco

App web para medir la altura del arco del pie en un escaneo 3D (archivo STL) y clasificar el tipo de pie, de
plano grado 3 a cavo grado 3, según la edad del paciente.

Hasta el 11/12/2026 era la pestaña "Medir arco" del Visor de Pisada. Desde esa fecha es un sistema aparte, con su
propio repositorio: no comparte código con el visor ni lo necesita para funcionar.

## Qué hace
- Abre uno o dos escaneos STL (binarios o de texto), uno por pie. Con dos archivos pregunta de qué pie es cada uno
  y sugiere el lado por el nombre del archivo.
- Acomoda el escaneo solo (vertical, largo del pie, apoyo en el suelo) y quita las piezas sueltas que no son el pie.
- Mide con cuatro herramientas: altura desde el suelo, cota vertical, distancia y **arco automático**, que busca el
  punto más alto de la planta del arco interno.
- Clasifica cada pie con el índice del arco (altura del arco ÷ largo del pie × 100) según el grupo de edad, y
  muestra la tabla de rangos de ese grupo.
- No guarda nada del paciente: los escaneos y las medidas viven en memoria hasta cerrar o hasta "Nuevo paciente".
  Solo las opciones de la herramienta (unidades, vistas) quedan guardadas en la computadora.

## Cómo abrirlo
Hace falta Node 22 o superior.

```
npm install
npm run dev
```

Queda en http://localhost:5180. Para la versión compilada: `npm run build` (sale en `dist/`) y `npm run preview`
(http://localhost:4180). Funciona sin internet.

## Escaneos de prueba
`npm run escaneos-prueba` crea dos escaneos inventados en `pruebas/salida/`. Con "Arco automático" tienen que dar
15,69 mm el izquierdo y 7,84 mm el derecho. Los escaneos de pacientes no se guardan en el repositorio (`.gitignore`
deja afuera todos los `.stl`).

## Dónde está cada cosa
- `src/escaneo/stl.ts`: lectura del STL, piezas sueltas, orientación.
- `src/escaneo/medicion.ts`: huella, arco automático, grupos de edad y rangos del índice.
- `src/escaneo/paneles.ts`: la vista 3D de cada pie (cámara, cubo de vistas, cotas, herramientas).
- `src/escaneo/estado.ts`: estado de la herramienta.
- `src/escaneo/VistaEscaneo.tsx`, `PanelEscaneo.tsx`, `DialogoLados.tsx`: la pantalla.
- `src/tipos.ts`: tipos de pie con sus nombres y colores. `src/index.css`: estilos.
- `docs/progreso.md`: estado, lo que se probó y lo pendiente. `CLAUDE.md`: reglas para trabajar en el proyecto.

## Relación con el Visor de Pisada
Los dos usan la misma escala de siete tipos de pie con los mismos nombres. El tipo que sale aquí se elige a mano en
el panel del visor. El botón "Ver en el modelo 3D", que lo pasaba con un clic cuando eran un solo programa, ya no
existe.
