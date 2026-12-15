# Medir Arco

Aplicación de escritorio (Windows) para medir la altura del arco del pie en escaneos 3D (STL) y clasificar el tipo de pie según la edad del paciente. Funciona 100 % sin internet y no guarda datos de pacientes.

**by: Don Carlos y Ernesto**

## Comandos principales

Requiere Node 22 o superior.

```bash
npm install
npm run dev          # Desarrollo web (http://localhost:5180)
npm run build        # Compila la aplicación web en dist/
npm run instalador   # Compila y genera el instalador .exe en instalador/
```

## Licencias (.lic)

Para generar un archivo de licencia firmado (sin recompilar el instalador):

```bash
npm run generar-licencia -- --meses 3
npm run generar-licencia -- --hasta 2027-06-15
```

El archivo `.lic` se crea dentro de `instalador/` (ignorado por Git). Mantén un respaldo seguro de `scripts/llave_privada.pem` fuera del repositorio para poder emitir futuras renovaciones.

## Escaneos de prueba

```bash
npm run escaneos-prueba
```

Genera dos archivos `.stl` sintéticos en `pruebas/salida/` (ignorados por Git).
