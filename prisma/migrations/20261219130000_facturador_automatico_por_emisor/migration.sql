-- El automático se prende o pausa por emisor (design D12); arranca pausado en todos.
ALTER TABLE `facturador_emisores` ADD COLUMN `automatico` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `facturador_config` DROP COLUMN `activo`;
