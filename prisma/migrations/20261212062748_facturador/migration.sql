-- CreateTable
CREATE TABLE `facturador_emisores` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cuit` VARCHAR(11) NOT NULL,
    `razon_social` VARCHAR(120) NOT NULL,
    `punto_venta` INTEGER NOT NULL,
    `entorno` ENUM('HOMOLOGACION', 'PRODUCCION') NOT NULL DEFAULT 'HOMOLOGACION',
    `cert_pem` TEXT NOT NULL,
    `clave_cifrada` TEXT NOT NULL,
    `cert_vence` DATETIME(3) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_por_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `facturador_emisores_cuit_key`(`cuit`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `facturador_metodos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `odoo_metodo_id` INTEGER NOT NULL,
    `nombre` VARCHAR(150) NOT NULL,
    `caja_nombre` VARCHAR(150) NOT NULL,
    `emisor_id` INTEGER NOT NULL,
    `creado_por_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `facturador_metodos_odoo_metodo_id_key`(`odoo_metodo_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `facturador_config` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `activo` BOOLEAN NOT NULL DEFAULT false,
    `horas_espera` INTEGER NOT NULL DEFAULT 72,
    `tope` DECIMAL(14, 2) NOT NULL DEFAULT 500000,
    `fecha_inicio` DATETIME(3) NULL,
    `creado_por_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `facturador_pagos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `odoo_pago_id` INTEGER NOT NULL,
    `odoo_orden_id` INTEGER NOT NULL,
    `orden_nombre` VARCHAR(64) NOT NULL,
    `odoo_metodo_id` INTEGER NOT NULL,
    `metodo_nombre` VARCHAR(150) NOT NULL,
    `caja_nombre` VARCHAR(150) NOT NULL,
    `cliente` VARCHAR(150) NOT NULL DEFAULT '',
    `monto` DECIMAL(14, 2) NOT NULL,
    `fecha_pago` DATETIME(3) NOT NULL,
    `estado` ENUM('PENDIENTE', 'EN_PROCESO', 'EMITIDA', 'ERROR') NOT NULL DEFAULT 'PENDIENTE',
    `error_mensaje` TEXT NULL,
    `emisor_id` INTEGER NULL,
    `pto_vta` INTEGER NULL,
    `cbte_nro_intento` INTEGER NULL,
    `cbte_nro` INTEGER NULL,
    `cae` VARCHAR(20) NULL,
    `cae_vence` DATETIME(3) NULL,
    `fecha_cbte` VARCHAR(8) NULL,
    `emitido_por_id` INTEGER NULL,
    `emitido_en` DATETIME(3) NULL,
    `nota_odoo_pendiente` BOOLEAN NOT NULL DEFAULT false,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `facturador_pagos_odoo_pago_id_key`(`odoo_pago_id`),
    INDEX `facturador_pagos_estado_fecha_pago_idx`(`estado`, `fecha_pago`),
    INDEX `facturador_pagos_odoo_metodo_id_idx`(`odoo_metodo_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `afip_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cuit` VARCHAR(11) NOT NULL,
    `servicio` VARCHAR(20) NOT NULL,
    `entorno` ENUM('HOMOLOGACION', 'PRODUCCION') NOT NULL,
    `token` TEXT NOT NULL,
    `sign` TEXT NOT NULL,
    `vence` DATETIME(3) NOT NULL,
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `afip_tokens_cuit_servicio_entorno_key`(`cuit`, `servicio`, `entorno`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `facturador_emisores` ADD CONSTRAINT `facturador_emisores_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `facturador_metodos` ADD CONSTRAINT `facturador_metodos_emisor_id_fkey` FOREIGN KEY (`emisor_id`) REFERENCES `facturador_emisores`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `facturador_metodos` ADD CONSTRAINT `facturador_metodos_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `facturador_config` ADD CONSTRAINT `facturador_config_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `facturador_pagos` ADD CONSTRAINT `facturador_pagos_emisor_id_fkey` FOREIGN KEY (`emisor_id`) REFERENCES `facturador_emisores`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `facturador_pagos` ADD CONSTRAINT `facturador_pagos_emitido_por_id_fkey` FOREIGN KEY (`emitido_por_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
