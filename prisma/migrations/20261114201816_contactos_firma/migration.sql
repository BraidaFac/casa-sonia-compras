-- AlterTable
ALTER TABLE `contacto_altas` ADD COLUMN `firmado_por_id` INTEGER NULL;

-- AddForeignKey
ALTER TABLE `contacto_altas` ADD CONSTRAINT `contacto_altas_firmado_por_id_fkey` FOREIGN KEY (`firmado_por_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
