ALTER TABLE `preparation_items`
  ADD COLUMN `paperId` VARCHAR(30) NULL AFTER `deckId`,
  ADD COLUMN `pinned` BOOLEAN NOT NULL DEFAULT false AFTER `difficulty`,
  ADD COLUMN `targetDate` DATE NULL AFTER `pinned`,
  ADD COLUMN `note` VARCHAR(280) NULL AFTER `targetDate`,
  DROP INDEX `preparation_items_userId_completed_createdAt_idx`,
  ADD INDEX `prep_items_user_comp_pin_date_idx` (`userId`, `completed`, `pinned`, `targetDate`, `createdAt` DESC);
