-- CreateTable
CREATE TABLE `study_decks` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `categoryId` VARCHAR(30) NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` VARCHAR(300) NULL,
    `accentColor` VARCHAR(16) NOT NULL DEFAULT '#4736e6',
    `iconKey` VARCHAR(40) NOT NULL DEFAULT 'layers',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `study_decks_userId_updatedAt_idx`(`userId`, `updatedAt` DESC),
    INDEX `study_decks_userId_categoryId_idx`(`userId`, `categoryId`),
    UNIQUE INDEX `study_decks_userId_name_key`(`userId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `study_deck_cards` (
    `id` VARCHAR(30) NOT NULL,
    `deckId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `questionId` VARCHAR(30) NULL,
    `front` TEXT NULL,
    `back` TEXT NULL,
    `note` TEXT NULL,
    `schedulerVersion` VARCHAR(32) NOT NULL DEFAULT 'fsrs-v1',
    `repetitions` SMALLINT NOT NULL DEFAULT 0,
    `intervalDays` SMALLINT NOT NULL DEFAULT 0,
    `easeFactor` DOUBLE NOT NULL DEFAULT 2.5,
    `stability` DOUBLE NOT NULL DEFAULT 0.4,
    `difficulty` DOUBLE NOT NULL DEFAULT 5.0,
    `mistakeCount` SMALLINT NOT NULL DEFAULT 0,
    `nextReviewAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastReviewedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `study_deck_cards_deckId_nextReviewAt_idx`(`deckId`, `nextReviewAt`),
    INDEX `study_deck_cards_userId_nextReviewAt_idx`(`userId`, `nextReviewAt`),
    INDEX `study_deck_cards_userId_questionId_idx`(`userId`, `questionId`),
    UNIQUE INDEX `study_deck_cards_deckId_questionId_key`(`deckId`, `questionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `study_decks` ADD CONSTRAINT `study_decks_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `study_decks` ADD CONSTRAINT `study_decks_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `exam_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `study_deck_cards` ADD CONSTRAINT `study_deck_cards_deckId_fkey` FOREIGN KEY (`deckId`) REFERENCES `study_decks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `study_deck_cards` ADD CONSTRAINT `study_deck_cards_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `study_deck_cards` ADD CONSTRAINT `study_deck_cards_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
