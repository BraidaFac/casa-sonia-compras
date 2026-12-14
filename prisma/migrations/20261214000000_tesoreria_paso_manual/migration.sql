-- Paso de Tesorería resuelto a mano por el usuario
ALTER TABLE `tesoreria_pasos` MODIFY `estado` ENUM('PENDIENTE', 'EN_CURSO', 'OK', 'ERROR', 'MANUAL') NOT NULL DEFAULT 'PENDIENTE';
