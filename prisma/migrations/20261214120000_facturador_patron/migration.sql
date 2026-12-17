-- AlterTable
ALTER TABLE `facturador_config` ADD COLUMN `patron_facturar` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `patron_omitir` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `posicion_patron` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `facturador_pagos` MODIFY `estado` ENUM('PENDIENTE', 'EN_PROCESO', 'EMITIDA', 'ERROR', 'OMITIDA') NOT NULL DEFAULT 'PENDIENTE';
