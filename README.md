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
# Bitácora visual de viajes — Documentación técnica

Aplicación **web** (SPA en una sola página): interfaz en `frontend/`, API REST en PHP bajo `backend/api/`, persistencia en **MySQL/MariaDB**.

**Manual de usuario final (lenguaje no técnico, listo para Word/PDF):** ver [`MANUAL_USUARIO.md`](MANUAL_USUARIO.md).

---

## Diagramas de referencia

| Recurso | Archivo |
|--------|---------|
| Diagrama de usuario | `assets/usuario.png` |
| Diagrama BPMN | `assets/bpmn.png` |

---

## 1. Stack y versiones recomendadas (implementación)

| Componente | Versión / notas |
|------------|-----------------|
| **PHP** | **8.0 o superior** (el código usa `declare(strict_types=1)`, `str_contains`, etc.). Probado con PHP incluido en **XAMPP** (p. ej. 8.2.x). |
| **Extensiones PHP obligatorias** | `pdo`, `pdo_mysql`, `json`, `mbstring` |
| **Base de datos** | **MySQL 5.7+** o **MariaDB 10.3+**, juego de caracteres **utf8mb4** |
| **Servidor web (producción local típica)** | **Apache 2.4** con `mod_rewrite` (opcional; existe `backend/api/.htaccess` para reenviar `Authorization`) y PHP como módulo o **php-fpm** |
| **Servidor web (desarrollo)** | `php -S` (servidor incorporado de PHP), document root = carpeta `backend/` |
| **Navegadores cliente** | **Chrome** o **Edge** recientes (JavaScript con `async/await`, `fetch`, `localStorage`) |
| **Node.js** | **No requerido** para la pila principal (PHP + MySQL). Los archivos `server.js` / `server-fixed.js` son un **prototipo alternativo** con Express + SQLite; no es la vía oficial documentada para esta entrega. |

---

## 2. Estructura del repositorio

```
/frontend
  index.html          # Interfaz única
  styles.css          # Estilos activos
  app.js              # Lógica cliente, llamadas API
  /assets             # Recursos estáticos
/backend
  /api
    bootstrap.php     # DB, CORS, auth, utilidades
    .htaccess         # Reescritura Authorization → Apache/PHP
    login.php
    logout.php
    session.php
    users.php
    posts.php
    pending.php
    review.php
  create_bvv_db.sql   # Referencia SQL (opcional)
  package.json        # Solo si usa el servidor Node experimental
README.md
MANUAL_USUARIO.md     # Manual para usuarios finales
```

> El README histórico mencionaba SQLite en `/data`; la implementación activa en `bootstrap.php` usa **MySQL** y crea la base `bvv_db` si no existe.

---

## 3. Variables de entorno (base de datos)

Definibles en el sistema o en `php.ini` / virtual host según el entorno:

| Variable | Valor por defecto | Descripción |
|----------|-------------------|-------------|
| `DB_HOST` | `127.0.0.1` | Host MySQL |
| `DB_PORT` | `3306` | Puerto |
| `DB_NAME` | `bvv_db` | Nombre de la base de datos |
| `DB_USER` | `root` | Usuario |
| `DB_PASS` | *(vacío)* | Contraseña |

La primera petición que inicializa `bootstrap.php` ejecuta `CREATE DATABASE IF NOT EXISTS`, crea tablas y **siembra usuarios demo** (si no existen).

---

## 4. Ejecución en local

### 4.1 XAMPP / Apache (recomendado en Windows)

1. Instale **XAMPP** con **Apache + MySQL + PHP 8.x**.
2. Copie el proyecto bajo `htdocs` (p. ej. `C:\xampp\htdocs\publicacion_vacaciones-master`).
3. Inicie **Apache** y **MySQL** desde el panel de control.
4. Abra en el navegador:  
   `http://localhost/publicacion_vacaciones-master/frontend/index.html`  
   (ajuste la ruta si el nombre de carpeta cambia.)

El cliente resuelve la API como `../backend/api/` respecto a `/frontend/` cuando el origen es el mismo host/puerto que Apache.

### 4.2 Servidor PHP integrado (sin Apache)

Desde la carpeta `backend/`:

```bash
php -S 127.0.0.1:8000 -t .
```

Sirva el frontend con cualquier servidor estático o abra `frontend/index.html` vía **Live Server** (puertos como 5500): el `app.js` usará entonces `http://127.0.0.1:8000/api` como base de la API.

### 4.3 Autenticación bajo Apache

Apache a veces no pasa el encabezado `Authorization` a PHP. El cliente envía también **`X-Auth-Token`**; el backend lo acepta. El archivo `backend/api/.htaccess` intenta reescribir `Authorization` para compatibilidad adicional (requiere `AllowOverride` adecuado).

---

## 5. Despliegue en servidor (VPS / nube, p. ej. Azure)

Resumen de pasos para personal técnico:

1. Máquina virtual o App Service con **PHP 8.x** y **MySQL/MariaDB** (o Azure Database for MySQL).
2. Subir el código; apuntar el **document root** del sitio web a la carpeta que sirva `frontend/` **o** configurar un **reverse proxy** que sirva estáticos en `/` y enrute `/backend/api/*.php` al intérprete PHP.
3. Definir variables de entorno `DB_*` hacia la instancia de base de datos.
4. Habilitar **HTTPS**; revisar CORS si el dominio del front difiere del de la API (`bootstrap.php` actualmente usa `Access-Control-Allow-Origin: *` — en producción conviene restringir orígenes).
5. Copiar el manual de usuario, añadir capturas reales y la URL pública definitiva.

---

## 6. API REST (referencia rápida)

Todas las respuestas son **JSON**; errores suelen incluir `"ok": false` y `"message"`.

| Método | Ruta (relativa a `/api/`) | Uso |
|--------|---------------------------|-----|
| POST | `login.php` | Cuerpo: `email`, `password` → `token`, `user` |
| GET | `session.php` | Cabecera `Authorization: Bearer …` o `X-Auth-Token` |
| POST | `logout.php` | Invalida sesión |
| GET/POST/DELETE | `users.php` | CRUD usuarios (rol rector) |
| GET/POST/PUT/DELETE | `posts.php` | Publicaciones |
| GET | `pending.php` | Pendientes de revisión |
| POST | `review.php` | Aprobar / rechazar |

---

## 7. Requerimientos funcionales y no funcionales (resumen)

- **RF1** Login por roles: `rector`, `padre`, `estudiante`; redirección por hash.
- **RF2** Filtro de palabras ofensivas en título + cuerpo.
- **RF3** Notificaciones simuladas en interfaz.
- **RF4** Filtros en perfil: búsqueda, usuario, fechas.
- **RF5** Galería de imágenes JPG/PNG, máx. **2 MB** por archivo; ubicación opcional.

- **RNF1** Contraseñas con **bcrypt** (`password_hash`).
- **RNF2** Consultas SQL parametrizadas; validación de imágenes en cliente y servidor.
- **RNF3** Navegadores modernos (ver tabla de versiones).
- **RNF4** Tipos MIME permitidos para imágenes.
- **RNF5** Persistencia en MySQL; esquema autocreado desde `bootstrap.php`.

---

## 8. Usuarios semilla (solo desarrollo / demo)

| Rol | Email | Contraseña |
|-----|-------|------------|
| rector | admin@carpinteria.com | admin123 |
| rector | admin2@carpinteria.com | admin456 |
| padre | padre1@demo.com | padre1234 |
| estudiante | estu1@demo.com | estu1234 |

**No usar en producción** sin cambiar contraseñas y políticas de seguridad.

---

## 9. Licencia y créditos

Prototipo académico / demostración. Ajuste esta sección según su institución.


