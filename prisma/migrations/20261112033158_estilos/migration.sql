-- CreateTable
CREATE TABLE `estilos_config` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `datos` JSON NOT NULL,
    `creado_por_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuente_subida` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(80) NOT NULL,
    `archivo` VARCHAR(80) NOT NULL,
    `formato` VARCHAR(10) NOT NULL,
    `bytes` INTEGER NOT NULL,
    `creado_por_id` INTEGER NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fuente_subida_archivo_key`(`archivo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `estilos_config` ADD CONSTRAINT `estilos_config_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuente_subida` ADD CONSTRAINT `fuente_subida_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
