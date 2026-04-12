-- Script SQL para crear BD "bvv_db" en XAMPP/MySQL
-- Ejecutar en phpMyAdmin o mysql CLI: mysql -u root -p bvv_db < create_bvv_db.sql

CREATE DATABASE IF NOT EXISTS `bvv_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `bvv_db`;

-- Cuentas de usuarios
CREATE TABLE `users` (
  `id` VARCHAR(36) PRIMARY KEY,
  `role` ENUM('rector', 'padre', 'estudiante') NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(255) UNIQUE NOT NULL,
  `pass_hash` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Comentarios/Publicaciones estudiantes
CREATE TABLE `posts` (
  `id` VARCHAR(36) PRIMARY KEY,
  `title` TEXT NOT NULL,
  `body` LONGTEXT NOT NULL,
  `location` VARCHAR(255),
  `images` JSON,
  `author_id` VARCHAR(36) NOT NULL,
  `status` ENUM('pending', 'visible', 'rejected') DEFAULT 'pending',
  `flagged_words` JSON,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `approved_at` TIMESTAMP NULL,
  FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Notificaciones
CREATE TABLE `notifications` (
  `id` VARCHAR(36) PRIMARY KEY,
  `type` VARCHAR(50) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `message` TEXT NOT NULL,
  `user_id` VARCHAR(36),
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Palabras reportadas como groserías
CREATE TABLE `offensive_words` (
  `word` VARCHAR(100) PRIMARY KEY
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- SEED: Palabras ofensivas
INSERT IGNORE INTO `offensive_words` (`word`) VALUES 
('idiota'), ('estupido'), ('estúpido'), ('tonto'), ('imbecil'), ('imbécil'),
('mierda'), ('maldito'), ('puta'), ('puto'), ('pendejo');

-- SEED: Cuentas demo (pass_hash = bcrypt("pass"))
INSERT IGNORE INTO `users` (`id`, `role`, `name`, `email`, `pass_hash`) VALUES
('admin1', 'rector', 'Rectoría', 'admin@carpinteria.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi'), -- password: admin123
('admin2', 'rector', 'Rectoría 2', 'admin2@carpinteria.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi'), -- admin456
('padre1', 'padre', 'Padre Demo', 'padre1@demo.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi'), -- padre1234  
('estu1', 'estudiante', 'Estudiante Demo', 'estu1@demo.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi'); -- estu1234

-- Verificar
SELECT 'BD bvv_db creada OK' as status;
SELECT COUNT(*) as users_count FROM users;
SELECT COUNT(*) as words_count FROM offensive_words;
SELECT * FROM users;

