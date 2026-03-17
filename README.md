# Bitácora visual de viajes (Prototipo)

## Estructura de carpetas (orden recomendado)

```
/frontend
  index.html
  styles.css
  app.js
  /assets
    /vendor
      bcrypt.min.js
    (imágenes del proyecto)
/backend
  package.json
  server.js
README.md
```

## Usuario

![Diagrama de usuario](assets/usuario.png)

## Diagrama de procesos (BPMN)

![Diagrama BPMN](assets/bpmn.png)

## Interfaz simple (según BPMN)

Este prototipo implementa el flujo básico:

- **Estudiante**: inicia sesión, redacta y envía una publicación.
- **Sistema**: filtra lenguaje ofensivo.
- **Rectoría/Padres**: si detecta lenguaje ofensivo, pasa a revisión (aprobar/rechazar).
- **Publicación**: si es aprobada (o no requiere revisión), se hace visible y se notifica a seguidores.

## Cuentas demo (login por roles)

Al iniciar por primera vez, el sistema crea usuarios demo (guardados en `localStorage`):

- **Rectoría (admin)**: usuario `admin`, contraseña `admin123`
- **Padre**: usuario `padre1`, contraseña `padre1234`
- **Estudiante**: usuario `estu1`, contraseña `estu1234`

La **Rectoría** puede crear/eliminar usuarios (Estudiantes y Padres) desde el panel “Administración de usuarios”.

### Cómo ejecutar

- **Opción A (rápida)**: abre `frontend/index.html` en tu navegador (doble clic).
- **Opción B (recomendada, con backend sirviendo el frontend)**:
  - En una terminal:
    - `cd backend`
    - `npm install`
    - `npm run dev`
  - Abre `http://localhost:5173`

## RF y RNF implementados (resumen)

### Requerimientos funcionales

- **RF1 Login con niveles de acceso**: roles `rector`, `padre`, `estudiante`. Se valida usuario/contraseña y se redirige por rol (ruta/hash).
- **RF2 Filtro automático de palabras ofensivas**: se analiza título+contenido; si detecta, se envía a revisión.
- **RF3 Notificaciones**: se generan al publicar, enviar a revisión, aprobar/rechazar y acciones clave.
- **RF4 Filtros de búsqueda por usuario y fecha**: en “Perfil” hay filtro por `usuario` + rango `desde/hasta`.
- **RF5 Bitácora visual (galería + ubicación opcional)**: publicaciones aceptan fotos (galería) y etiqueta de ubicación opcional.

### Requerimientos no funcionales

- **RNF1 Seguridad**: contraseñas encriptadas con **bcrypt** (librería `assets/vendor/bcrypt.min.js`).
- **RNF2 Rendimiento**: filtros se ejecutan en memoria; validación de imágenes con límite **2 MB** por archivo.
- **RNF3 Compatibilidad**: pensado para **Chrome** y **Edge** (ES2020+).
- **RNF4 Protección de archivos**: solo se aceptan imágenes `jpg/png` (`accept` + validación por MIME).
- **RNF5 Escalabilidad**: estructura de estado y filtros por campos (usuario/fecha) preparada para múltiples usuarios en `localStorage`.

