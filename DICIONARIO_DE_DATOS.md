# Diccionario de Datos - Bitácora Visual de Viajes (BVV)

## Base de Datos: `bvv_db` (MySQL/XAMPP, utf8mb4)

### 1. Tabla `users` - Cuentas de Usuarios
| Columna | Tipo | PK/FK | NOT NULL | Descripción | Ejemplo |
|---------|------|-------|----------|-------------|---------|
| `id`    | VARCHAR(36) | PK | Sí | UUID v4 | '123e4567-e89b-12d3-a456-426614174000' |
| `role`  | ENUM('rector','padre','estudiante') | - | Sí | Rol usuario | 'estudiante' |
| `name`  | VARCHAR(100) | - | Sí | Nombre completo | 'Juan Pérez' |
| `email` | VARCHAR(255) | UNIQUE | Sí | Email único | 'estu1@demo.com' |
| `pass_hash` | VARCHAR(255) | - | Sí | Hash bcrypt contraseña | '$2a$10$...' |
| `created_at` | TIMESTAMP | - | No | Auto: fecha creación | '2024-03-24 10:30:00' |

**Demo seeded:**
- admin@carpinteria.com (rector, pass: admin123)
- estu1@demo.com (estudiante, pass: estu1234)

### 2. Tabla `posts` - Comentarios/Publicaciones Estudiantes
| Columna | Tipo | PK/FK | NOT NULL | Descripción | Ejemplo |
|---------|------|-------|----------|-------------|---------|
| `id` | VARCHAR(36) | PK | Sí | UUID publicación | 'uuid-post-1' |
| `title` | TEXT | - | Sí | Título post | 'Mi viaje a Machu Picchu' |
| `body` | LONGTEXT | - | Sí | Contenido/comentario | 'Hoy visité...' |
| `location` | VARCHAR(255) | - | No | Ubicación opcional | 'Cusco, Perú' |
| `images` | JSON | - | No | Array fotos [{name, dataUrl}] | '[{"name":"foto.jpg","dataUrl":"data:..."}]' |
| `author_id` | VARCHAR(36) | FK users.id | Sí | Autor (estudiante) | 'estu1' |
| `status` | ENUM('pending','visible','rejected') | - | No (def:pending) | Flujo BPMN | 'visible' |
| `flagged_words` | JSON | - | No | Groserías detectadas | '["idiota","puto"]' |
| `created_at` | TIMESTAMP | - | No (auto) | Fecha creación | '2024-03-24 11:00:00' |
| `approved_at` | TIMESTAMP | - | No | Aprobación rector/padre | '2024-03-24 11:05:00' |

### 3. Tabla `notifications` - Notificaciones Sistema
| Columna | Tipo | PK/FK | NOT NULL | Descripción | Ejemplo |
|---------|------|-------|----------|-------------|---------|
| `id` | VARCHAR(36) | PK | Sí | UUID | 'uuid-notif-1' |
| `type` | VARCHAR(50) | - | Sí | ok/warn/danger | 'ok' |
| `title` | VARCHAR(255) | - | Sí | Título corto | 'Publicación aprobada' |
| `message` | TEXT | - | Sí | Detalle | 'Tu post es visible' |
| `user_id` | VARCHAR(36) | FK users.id | No | Receptor | 'estu1' |
| `created_at` | TIMESTAMP | - | No (auto) | Fecha | '2024-03-24 11:05:00' |

### 4. Tabla `offensive_words` - Diccionario Groserías
| Columna | Tipo | PK | NOT NULL | Descripción | Ejemplo |
|---------|------|-----|----------|-------------|---------|
| `word` | VARCHAR(100) | PK | Sí | Palabra grosera | 'idiota' |

**Seeded (11):**
idiota, estupido, estúpido, tonto, imbécil, mierda, maldito, puta, puto, pendejo

## Relaciones
```
users 1⟷N posts (author_id)
users 1⟷N notifications (user_id)
```

## Flujo BPMN en BD
1. Estudiante POST → detect flagged_words → status='pending'
2. Rector/Padre PATCH /approve → status='visible', approved_at
3. Notif generada por cambios status

## Queries útiles
```sql
-- Usuarios no rectores
SELECT * FROM users WHERE role != 'rector';

-- Posts pendientes revisión  
SELECT * FROM posts WHERE status = 'pending';

-- Posts flagged (con groserías)
SELECT * FROM posts WHERE JSON_LENGTH(flagged_words) > 0;

-- Conteo por status
SELECT status, COUNT(*) FROM posts GROUP BY status;
```

**Script creación:** `backend/create_bvv_db.sql` (ejecutar en phpMyAdmin)

Diccionario completo listo para documentación/prototipo.
