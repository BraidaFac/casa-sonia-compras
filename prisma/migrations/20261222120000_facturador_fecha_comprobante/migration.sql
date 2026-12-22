-- Fecha del comprobante configurable (design D14): por defecto la de emisión, como hasta ahora.
ALTER TABLE `facturador_config` ADD COLUMN `fecha_comprobante` ENUM('EMISION', 'VENTA') NOT NULL DEFAULT 'EMISION';
