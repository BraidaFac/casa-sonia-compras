-- CreateTable
CREATE TABLE `interes_ejecuciones` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `origen` VARCHAR(191) NOT NULL,
    `estado` VARCHAR(191) NOT NULL DEFAULT 'EN_CURSO',
    `revertidos` INTEGER NOT NULL DEFAULT 0,
    `omitidos` INTEGER NOT NULL DEFAULT 0,
    `errores` INTEGER NOT NULL DEFAULT 0,
    `importe_total` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `motivo` TEXT NULL,
    `fin` DATETIME(3) NULL,
    `creado_por_id` INTEGER NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    INDEX `interes_ejecuciones_estado_idx`(`estado`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `interes_reversiones` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `move_id` INTEGER NOT NULL,
    `comprobante` VARCHAR(191) NOT NULL,
    `partner_id` INTEGER NOT NULL,
    `contacto` VARCHAR(191) NOT NULL,
    `importe` DECIMAL(14, 2) NOT NULL,
    `estado` VARCHAR(191) NOT NULL,
    `reversion_id` INTEGER NULL,
    `motivo` TEXT NULL,
    `ejecucion_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `interes_reversiones_move_id_key`(`move_id`),
    INDEX `interes_reversiones_ejecucion_id_idx`(`ejecucion_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `interes_ejecuciones` ADD CONSTRAINT `interes_ejecuciones_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `interes_reversiones` ADD CONSTRAINT `interes_reversiones_ejecucion_id_fkey` FOREIGN KEY (`ejecucion_id`) REFERENCES `interes_ejecuciones`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
