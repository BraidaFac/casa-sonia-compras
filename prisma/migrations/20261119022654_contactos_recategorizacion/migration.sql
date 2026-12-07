-- CreateTable
CREATE TABLE `recategorizacion_ejecuciones` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `origen` VARCHAR(191) NOT NULL,
    `estado` VARCHAR(191) NOT NULL DEFAULT 'EN_CURSO',
    `etiqueta_id` INTEGER NULL,
    `cambiados` INTEGER NOT NULL DEFAULT 0,
    `omitidos` INTEGER NOT NULL DEFAULT 0,
    `errores` INTEGER NOT NULL DEFAULT 0,
    `detalle` JSON NULL,
    `motivo` TEXT NULL,
    `fin` DATETIME(3) NULL,
    `creado_por_id` INTEGER NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    INDEX `recategorizacion_ejecuciones_estado_idx`(`estado`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `recategorizacion_ejecuciones` ADD CONSTRAINT `recategorizacion_ejecuciones_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
