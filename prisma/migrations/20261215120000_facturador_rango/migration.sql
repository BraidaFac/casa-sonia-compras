-- AlterTable
ALTER TABLE `facturador_config` ADD COLUMN `tope_activo` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `base` DECIMAL(14, 2) NOT NULL DEFAULT 500000,
    ADD COLUMN `base_activa` BOOLEAN NOT NULL DEFAULT true;
