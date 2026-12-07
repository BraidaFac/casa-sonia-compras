-- CreateTable
CREATE TABLE `credito_ejecuciones` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `origen` VARCHAR(191) NOT NULL,
    `estado` VARCHAR(191) NOT NULL DEFAULT 'EN_CURSO',
    `contactos` INTEGER NOT NULL DEFAULT 0,
    `aplicaciones` INTEGER NOT NULL DEFAULT 0,
    `errores` INTEGER NOT NULL DEFAULT 0,
    `importe_total` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `motivo` TEXT NULL,
    `fin` DATETIME(3) NULL,
    `creado_por_id` INTEGER NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    INDEX `credito_ejecuciones_estado_idx`(`estado`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `credito_aplicaciones` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ejecucion_id` INTEGER NOT NULL,
    `partner_id` INTEGER NOT NULL,
    `contacto` VARCHAR(191) NOT NULL,
    `credito_line_id` INTEGER NULL,
    `credito_comprobante` VARCHAR(191) NULL,
    `deuda_line_id` INTEGER NULL,
    `deuda_comprobante` VARCHAR(191) NULL,
    `vencimiento` VARCHAR(191) NULL,
    `importe` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `estado` VARCHAR(191) NOT NULL,
    `error` TEXT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `credito_aplicaciones_ejecucion_id_idx`(`ejecucion_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `credito_ejecuciones` ADD CONSTRAINT `credito_ejecuciones_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `credito_aplicaciones` ADD CONSTRAINT `credito_aplicaciones_ejecucion_id_fkey` FOREIGN KEY (`ejecucion_id`) REFERENCES `credito_ejecuciones`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
