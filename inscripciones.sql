-- VSGAME · Base de datos de inscripciones a torneos
-- Ejecutar con: mysql -h 127.0.0.1 -P 3306 -u root -p < inscripciones.sql
--
-- Se reutiliza la base "login" que ya usa el registro de usuarios.
-- Cada equipo se guarda en una sola fila; los integrantes se almacenan como JSON.

CREATE DATABASE IF NOT EXISTS login
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE login;

CREATE TABLE IF NOT EXISTS inscripciones (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario VARCHAR(100) NOT NULL,
    juego VARCHAR(50) NOT NULL,
    modalidad VARCHAR(50) NOT NULL,
    equipo VARCHAR(100) NOT NULL,
    nombre_capitan VARCHAR(150) NOT NULL,
    nickname_capitan VARCHAR(100) NOT NULL,
    correo VARCHAR(150) NOT NULL,
    contacto VARCHAR(120) NULL,
    cupos TINYINT UNSIGNED NOT NULL,
    integrantes JSON NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_equipo_juego (juego, equipo),
    UNIQUE KEY uq_usuario_juego (usuario, juego)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;
