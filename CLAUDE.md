# Medir Arco

App web para que el doctor de Lima Blue mida el arco del pie en un escaneo 3D (STL) y clasifique el tipo de pie.
Se separó del Visor de Pisada el 11/12/2026 (era su pestaña "Medir arco"); son dos sistemas independientes.
Estado, pruebas y pendientes: docs/progreso.md (leerlo al empezar). Presentación general: README.md.

## Reglas
- No guardar datos del paciente: escaneos y medidas solo en memoria. Lo único que queda en la computadora son las
  opciones de la herramienta (`localStorage`, clave `medirArco.opciones.v1`). El grupo de edad no se guarda.
- Los archivos `.stl` no van al repositorio (están en `.gitignore`). Para probar, `npm run escaneos-prueba`.
- Debe funcionar sin internet: nada de CDNs (fuente Inter local).
- Sin dependencia del Visor de Pisada: no importar código de ese repositorio ni llamarlo.
- La escala de tipos de pie (P3, P2, P1, N, C1, C2, C3) y sus nombres son los mismos del Visor de Pisada. Si se
  cambian aquí, hay que cambiarlos allá, y al revés.
- Los rangos del índice son valores propuestos, pendientes de validación clínica: no cambiarlos sin el doctor.
- Stack: Vite, React, TypeScript, three.js, Zustand, Tailwind v4.
- Código y nombres en español.

## Convenciones
- Unidades del escaneo: las del archivo (por defecto mm; la opción "Unidades del archivo" da los mm por unidad).
  Después de cargar, Z es vertical, el largo del pie va en X y el punto más bajo queda en Z = 0.
- Pie derecho D, pie izquierdo I. En pantalla el izquierdo va a la izquierda (`ORDEN_PIES`).
- Valores clínicos en un solo lugar: `GRUPOS` (rangos por edad) y `clasificar` en src/escaneo/medicion.ts.
- Vista 3D (src/escaneo/paneles.ts): three.js directo, un lienzo por pie (`PanelPie`), sin React Three Fiber. Los
  paneles se crean una vez y se dibujan en un solo ciclo (`empezarDibujo`). Las cotas se dibujan en SVG encima.
- Las vistas se definen para el pie izquierdo; el derecho ve sus costados espejados.
- Tipos de pie, nombres y colores: src/tipos.ts. Tema y estilos: src/index.css.
- En desarrollo, `window.__escaneo` da acceso al estado y a `abrirArchivos`, `arcoAutomatico` y `panel`.

## Comandos
- `npm run dev` servidor local (puerto 5180) · `npm run build` compila a dist/ · `npm run preview` (puerto 4180)
- `npm run escaneos-prueba` crea los dos escaneos de prueba en pruebas/salida/
