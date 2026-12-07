-- CreateTable
CREATE TABLE `contactos_config` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `datos` JSON NOT NULL,
    `creado_por_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `veraz_consultas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `documento` VARCHAR(191) NOT NULL,
    `sexo` VARCHAR(191) NULL,
    `estado` VARCHAR(191) NOT NULL,
    `informe` JSON NULL,
    `pdf` LONGBLOB NULL,
    `error` TEXT NULL,
    `creado_por_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `veraz_consultas_documento_creado_en_idx`(`documento`, `creado_en`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contacto_altas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `estado` VARCHAR(191) NOT NULL DEFAULT 'PENDIENTE',
    `documento` VARCHAR(191) NOT NULL,
    `datos` JSON NOT NULL,
    `consulta_id` INTEGER NULL,
    `partner_id` INTEGER NULL,
    `adjunto_id` INTEGER NULL,
    `error` TEXT NULL,
    `creado_por_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contacto_eventos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `partner_id` INTEGER NOT NULL,
    `tipo` VARCHAR(191) NOT NULL,
    `anterior` TEXT NULL,
    `nuevo` TEXT NULL,
    `motivo` TEXT NULL,
    `creado_por_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `contacto_eventos_partner_id_idx`(`partner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `contactos_config` ADD CONSTRAINT `contactos_config_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `veraz_consultas` ADD CONSTRAINT `veraz_consultas_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contacto_altas` ADD CONSTRAINT `contacto_altas_consulta_id_fkey` FOREIGN KEY (`consulta_id`) REFERENCES `veraz_consultas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contacto_altas` ADD CONSTRAINT `contacto_altas_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contacto_eventos` ADD CONSTRAINT `contacto_eventos_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
