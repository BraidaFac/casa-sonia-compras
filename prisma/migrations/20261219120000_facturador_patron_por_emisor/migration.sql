-- El ciclo del patrón pasa a llevarse por emisor (design D11).
ALTER TABLE `facturador_emisores` ADD COLUMN `posicion_patron` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `facturador_config` DROP COLUMN `posicion_patron`;
