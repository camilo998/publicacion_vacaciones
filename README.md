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
  /api
    bootstrap.php
    login.php
    logout.php
    session.php
    users.php
    posts.php
    pending.php
    review.php
  /data
    app.sqlite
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

Al iniciar por primera vez, el backend PHP crea usuarios demo en SQLite:

- **Rectoría**: `admin@carpinteria.com` / `admin123`
- **Rectoría (2)**: `admin2@carpinteria.com` / `admin456`
- **Padre**: `padre1@demo.com` / `padre1234`
- **Estudiante**: `estu1@demo.com` / `estu1234`

La **Rectoría** puede crear/eliminar usuarios (Estudiantes y Padres) desde el panel “Administración de usuarios”.

### Cómo ejecutar

- Inicia API PHP:
  - `cd backend`
  - `php -S 127.0.0.1:8000 -t .`
- Abre frontend:
  - `frontend/index.html` (doble clic) o sírvelo con cualquier servidor estático.
- El frontend consume la API en `http://localhost:8000/api`.

## RF y RNF implementados (resumen)

### Requerimientos funcionales

- **RF1 Login con niveles de acceso**: roles `rector`, `padre`, `estudiante`. Se valida usuario/contraseña y se redirige por rol (ruta/hash).
- **RF2 Filtro automático de palabras ofensivas**: se analiza título+contenido; si detecta, se envía a revisión.
- **RF3 Notificaciones**: se generan al publicar, enviar a revisión, aprobar/rechazar y acciones clave.
- **RF4 Filtros de búsqueda por usuario y fecha**: en “Perfil” hay filtro por `usuario` + rango `desde/hasta`.
- **RF5 Bitácora visual (galería + ubicación opcional)**: publicaciones aceptan fotos (galería) y etiqueta de ubicación opcional.

### Requerimientos no funcionales

- **RNF1 Seguridad**: contraseñas encriptadas con **bcrypt** en backend PHP (`password_hash`).
- **RNF2 Rendimiento**: filtros con consultas SQL y validación de imágenes con límite **2 MB** por archivo.
- **RNF3 Compatibilidad**: pensado para **Chrome** y **Edge** (ES2020+).
- **RNF4 Protección de archivos**: solo se aceptan imágenes `jpg/png` (`accept` + validación por MIME).
- **RNF5 Escalabilidad**: datos persistentes en SQLite con CRUD vía API.

