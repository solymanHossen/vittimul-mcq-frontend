-- Migration: Modern Exam & Study Ecosystem (Mark Sheet, Cutoff, Crowd Stats, OMR, PDFs, Knowledge Hub, Read State, Semi-Annual Plans)

ALTER TABLE `users`
  ADD COLUMN `studentCode` VARCHAR(20) NULL,
  ADD COLUMN `referralCode` VARCHAR(24) NULL,
  ADD COLUMN `referredById` VARCHAR(30) NULL,
  ADD UNIQUE INDEX `users_studentCode_key`(`studentCode`),
  ADD UNIQUE INDEX `users_referralCode_key`(`referralCode`);

ALTER TABLE `exam_sources`
  ADD COLUMN `authority` VARCHAR(80) NULL,
  ADD INDEX `exam_sources_authority_idx`(`authority`);

ALTER TABLE `question_stats`
  ADD COLUMN `totalSkipped` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `optionCounts` JSON NULL;

ALTER TABLE `exams`
  ADD COLUMN `cutoffMarkCenti` INTEGER NULL,
  ADD COLUMN `syllabusSummary` TEXT NULL,
  ADD COLUMN `supportsOmr` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `omrExtraMin` SMALLINT NOT NULL DEFAULT 15,
  ADD COLUMN `seasonTag` VARCHAR(120) NULL;

ALTER TABLE `exam_attempts`
  ADD COLUMN `examMode` VARCHAR(16) NOT NULL DEFAULT 'IN_APP';

ALTER TABLE `study_decks`
  ADD COLUMN `isOfficial` BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE `subscription_plans`
  ADD COLUMN `semiAnnualPricePaisa` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `allowedCategoryCodes` JSON NULL,
  ADD COLUMN `includesVideos` BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE `user_subscriptions`
  MODIFY COLUMN `billingCycle` ENUM('MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'YEARLY', 'LIFETIME') NOT NULL DEFAULT 'MONTHLY';

ALTER TABLE `payment_orders`
  MODIFY COLUMN `billingCycle` ENUM('MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'YEARLY', 'LIFETIME') NOT NULL;

CREATE TABLE `study_resources` (
  `id` VARCHAR(30) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NULL,
  `kind` ENUM('PDF_LECTURE', 'SYLLABUS', 'OMR_SHEET', 'STUDY_NOTE') NOT NULL DEFAULT 'PDF_LECTURE',
  `fileUrl` VARCHAR(512) NULL,
  `contentMd` TEXT NULL,
  `pageCount` SMALLINT NOT NULL DEFAULT 1,
  `isFree` BOOLEAN NOT NULL DEFAULT true,
  `categoryId` VARCHAR(30) NULL,
  `subjectId` VARCHAR(30) NULL,
  `topicId` VARCHAR(30) NULL,
  `examId` VARCHAR(30) NULL,
  `order` SMALLINT NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `study_resources_kind_order_idx`(`kind`, `order`),
  INDEX `study_resources_categoryId_kind_idx`(`categoryId`, `kind`),
  INDEX `study_resources_subjectId_kind_idx`(`subjectId`, `kind`),
  INDEX `study_resources_examId_idx`(`examId`),
  CONSTRAINT `study_resources_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `exam_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `study_resources_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `subjects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `study_resources_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `topics`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `study_resources_examId_fkey` FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `knowledge_entries` (
  `id` VARCHAR(30) NOT NULL,
  `kind` ENUM('DYNAMIC_INFO', 'CURRENT_AFFAIRS', 'ENCYCLOPEDIA', 'CORRECTION') NOT NULL DEFAULT 'DYNAMIC_INFO',
  `title` VARCHAR(220) NOT NULL,
  `summary` VARCHAR(400) NULL,
  `content` TEXT NOT NULL,
  `categoryTag` VARCHAR(80) NULL,
  `subjectId` VARCHAR(30) NULL,
  `linkedQuestionId` VARCHAR(30) NULL,
  `linkedExamId` VARCHAR(30) NULL,
  `effectiveDate` DATETIME(3) NULL,
  `verifiedAt` DATETIME(3) NULL,
  `isPinned` BOOLEAN NOT NULL DEFAULT false,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `knowledge_entries_kind_isPinned_createdAt_idx`(`kind`, `isPinned`, `createdAt` DESC),
  INDEX `knowledge_entries_subjectId_kind_idx`(`subjectId`, `kind`),
  INDEX `knowledge_entries_linkedQuestionId_idx`(`linkedQuestionId`),
  INDEX `knowledge_entries_linkedExamId_idx`(`linkedExamId`),
  CONSTRAINT `knowledge_entries_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `subjects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `knowledge_entries_linkedQuestionId_fkey` FOREIGN KEY (`linkedQuestionId`) REFERENCES `questions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `knowledge_entries_linkedExamId_fkey` FOREIGN KEY (`linkedExamId`) REFERENCES `exams`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `user_paper_read_states` (
  `id` VARCHAR(30) NOT NULL,
  `userId` VARCHAR(30) NOT NULL,
  `entityType` VARCHAR(16) NOT NULL,
  `entityId` VARCHAR(30) NOT NULL,
  `checkedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `user_paper_read_states_userId_entityType_entityId_key`(`userId`, `entityType`, `entityId`),
  INDEX `user_paper_read_states_userId_entityType_checkedAt_idx`(`userId`, `entityType`, `checkedAt` DESC),
  CONSTRAINT `user_paper_read_states_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
