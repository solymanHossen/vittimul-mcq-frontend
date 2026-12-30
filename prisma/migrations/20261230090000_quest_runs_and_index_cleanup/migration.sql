-- DropIndex
DROP INDEX `users_phone_idx` ON `users`;

-- DropIndex
DROP INDEX `refresh_tokens_userId_idx` ON `refresh_tokens`;

-- DropIndex
DROP INDEX `refresh_tokens_familyId_idx` ON `refresh_tokens`;

-- DropIndex
DROP INDEX `verification_otps_email_usedAt_idx` ON `verification_otps`;

-- DropIndex
DROP INDEX `questions_status_deletedAt_idx` ON `questions`;

-- DropIndex
DROP INDEX `questions_statement_idx` ON `questions`;

-- DropIndex
DROP INDEX `exams_title_idx` ON `exams`;

-- DropIndex
DROP INDEX `exam_attempts_examId_status_isRanked_finalScoreCenti_duratio_idx` ON `exam_attempts`;

-- DropIndex
DROP INDEX `user_question_progress_userId_isBookmarked_idx` ON `user_question_progress`;

-- DropIndex
DROP INDEX `audit_logs_action_idx` ON `audit_logs`;

-- DropIndex
DROP INDEX `audit_logs_severity_idx` ON `audit_logs`;

-- DropIndex
DROP INDEX `audit_logs_actorUserId_idx` ON `audit_logs`;

-- AlterTable
ALTER TABLE `daily_learning_activity` MODIFY `questionsAnswered` INTEGER NOT NULL DEFAULT 0,
    MODIFY `reviewsCompleted` INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `quest_runs` (
    `id` VARCHAR(64) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `subjectId` VARCHAR(30) NOT NULL,
    `topicId` VARCHAR(30) NULL,
    `mode` VARCHAR(24) NOT NULL,
    `dayKey` VARCHAR(16) NOT NULL,
    `xpAwarded` INTEGER NOT NULL DEFAULT 0,
    `accuracyPct` TINYINT NOT NULL DEFAULT 0,
    `completedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `quest_runs_userId_dayKey_idx`(`userId`, `dayKey`),
    INDEX `quest_runs_userId_completedAt_idx`(`userId`, `completedAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `quest_runs` ADD CONSTRAINT `quest_runs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
