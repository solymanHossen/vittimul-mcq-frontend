-- AlterTable
ALTER TABLE `exam_attempts` ADD COLUMN `isArchivePractice` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `exams` ADD COLUMN `archiveReason` VARCHAR(300) NULL,
    ADD COLUMN `archiveSession` VARCHAR(64) NULL,
    ADD COLUMN `archiveYear` SMALLINT NULL,
    ADD COLUMN `archivedAt` DATETIME(3) NULL,
    ADD COLUMN `archivedById` VARCHAR(30) NULL,
    ADD COLUMN `avgScoreCenti` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `bookmarkCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `difficulty` TINYINT NOT NULL DEFAULT 2,
    ADD COLUMN `hasSolutions` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `questionCount` SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN `rankedAttempts` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `subjectId` VARCHAR(30) NULL,
    ADD COLUMN `topScoreCenti` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `totalAttempts` INTEGER NOT NULL DEFAULT 0,
    MODIFY `status` ENUM('DRAFT', 'IN_REVIEW', 'SCHEDULED', 'LIVE', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE `question_mnemonics` MODIFY `status` ENUM('DRAFT', 'IN_REVIEW', 'SCHEDULED', 'LIVE', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL DEFAULT 'IN_REVIEW';

-- AlterTable
ALTER TABLE `questions` MODIFY `status` ENUM('DRAFT', 'IN_REVIEW', 'SCHEDULED', 'LIVE', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE `refresh_tokens` ADD COLUMN `clientType` VARCHAR(16) NOT NULL DEFAULT 'WEB',
    ADD COLUMN `deviceName` VARCHAR(120) NULL,
    ADD COLUMN `ipHash` CHAR(64) NULL,
    ADD COLUMN `lastUsedAt` DATETIME(3) NULL,
    ADD COLUMN `replacedByJti` VARCHAR(128) NULL,
    ADD COLUMN `userAgent` VARCHAR(255) NULL;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `hasPassword` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `onboardingCompleted` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `phoneVerifiedAt` DATETIME(3) NULL,
    ADD COLUMN `profileCompletedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `phone_otp_challenges` (
    `id` VARCHAR(30) NOT NULL,
    `phone` VARCHAR(24) NOT NULL,
    `purpose` ENUM('AUTH', 'REGISTER', 'LINK_PHONE', 'RECOVERY') NOT NULL DEFAULT 'AUTH',
    `otpHash` CHAR(64) NOT NULL,
    `otpSalt` CHAR(32) NOT NULL,
    `failedAttempts` TINYINT NOT NULL DEFAULT 0,
    `maxAttempts` TINYINT NOT NULL DEFAULT 5,
    `ipHash` CHAR(64) NULL,
    `resendAvailableAt` DATETIME(3) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `consumedAt` DATETIME(3) NULL,
    `userId` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `phone_otp_challenges_phone_purpose_consumedAt_createdAt_idx`(`phone`, `purpose`, `consumedAt`, `createdAt` DESC),
    INDEX `phone_otp_challenges_expiresAt_idx`(`expiresAt`),
    INDEX `phone_otp_challenges_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_archive_events` (
    `id` VARCHAR(30) NOT NULL,
    `examId` VARCHAR(30) NOT NULL,
    `action` ENUM('ARCHIVED', 'RESTORED', 'AUTO_ARCHIVED') NOT NULL,
    `fromStatus` ENUM('DRAFT', 'IN_REVIEW', 'SCHEDULED', 'LIVE', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL,
    `toStatus` ENUM('DRAFT', 'IN_REVIEW', 'SCHEDULED', 'LIVE', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL,
    `reason` VARCHAR(300) NULL,
    `actorId` VARCHAR(30) NULL,
    `snapshotStats` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `exam_archive_events_examId_createdAt_idx`(`examId`, `createdAt` DESC),
    INDEX `exam_archive_events_actorId_createdAt_idx`(`actorId`, `createdAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_bookmarks` (
    `userId` VARCHAR(30) NOT NULL,
    `examId` VARCHAR(30) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `exam_bookmarks_examId_idx`(`examId`),
    INDEX `exam_bookmarks_userId_createdAt_idx`(`userId`, `createdAt` DESC),
    PRIMARY KEY (`userId`, `examId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `audit_logs_action_timestamp_idx` ON `audit_logs`(`action`, `timestamp` DESC);

-- CreateIndex
CREATE INDEX `audit_logs_severity_timestamp_idx` ON `audit_logs`(`severity`, `timestamp` DESC);

-- CreateIndex
CREATE INDEX `audit_logs_actorUserId_timestamp_idx` ON `audit_logs`(`actorUserId`, `timestamp` DESC);

-- CreateIndex
CREATE INDEX `auth_challenges_userId_purpose_consumedAt_createdAt_idx` ON `auth_challenges`(`userId`, `purpose`, `consumedAt`, `createdAt` DESC);

-- CreateIndex
CREATE INDEX `exam_attempts_userId_examId_status_finalScoreCenti_idx` ON `exam_attempts`(`userId`, `examId`, `status`, `finalScoreCenti` DESC);

-- CreateIndex
CREATE INDEX `exam_attempts_userId_submittedAt_idx` ON `exam_attempts`(`userId`, `submittedAt` DESC);

-- CreateIndex
CREATE INDEX `exams_status_deletedAt_createdAt_id_idx` ON `exams`(`status`, `deletedAt`, `createdAt` DESC, `id` DESC);

-- CreateIndex
CREATE INDEX `exams_status_deletedAt_archivedAt_id_idx` ON `exams`(`status`, `deletedAt`, `archivedAt` DESC, `id` DESC);

-- CreateIndex
CREATE INDEX `exams_status_deletedAt_categoryId_archivedAt_id_idx` ON `exams`(`status`, `deletedAt`, `categoryId`, `archivedAt` DESC, `id` DESC);

-- CreateIndex
CREATE INDEX `exams_status_deletedAt_archiveYear_archivedAt_idx` ON `exams`(`status`, `deletedAt`, `archiveYear`, `archivedAt` DESC);

-- CreateIndex
CREATE INDEX `exams_status_deletedAt_subjectId_archivedAt_idx` ON `exams`(`status`, `deletedAt`, `subjectId`, `archivedAt` DESC);

-- CreateIndex
CREATE INDEX `exams_status_deletedAt_difficulty_archivedAt_idx` ON `exams`(`status`, `deletedAt`, `difficulty`, `archivedAt` DESC);

-- CreateIndex
CREATE INDEX `exams_status_deletedAt_totalAttempts_id_idx` ON `exams`(`status`, `deletedAt`, `totalAttempts` DESC, `id` DESC);

-- CreateIndex
CREATE INDEX `exams_status_deletedAt_endsAt_idx` ON `exams`(`status`, `deletedAt`, `endsAt`);

-- CreateIndex
CREATE INDEX `exams_archivedById_idx` ON `exams`(`archivedById`);

-- CreateIndex
CREATE FULLTEXT INDEX `exams_title_idx` ON `exams`(`title`);

-- CreateIndex
CREATE INDEX `friend_challenges_hostId_createdAt_idx` ON `friend_challenges`(`hostId`, `createdAt`);

-- CreateIndex
CREATE INDEX `questions_deletedAt_createdAt_id_idx` ON `questions`(`deletedAt`, `createdAt` DESC, `id` DESC);

-- CreateIndex
CREATE INDEX `refresh_tokens_userId_revokedAt_expiresAt_idx` ON `refresh_tokens`(`userId`, `revokedAt`, `expiresAt`);

-- CreateIndex
CREATE INDEX `refresh_tokens_familyId_revokedAt_idx` ON `refresh_tokens`(`familyId`, `revokedAt`);

-- CreateIndex
CREATE INDEX `users_isActive_deletedAt_targetTrack_contributorPoints_idx` ON `users`(`isActive`, `deletedAt`, `targetTrack`, `contributorPoints` DESC);

-- CreateIndex
CREATE UNIQUE INDEX `users_phone_activeMarker_key` ON `users`(`phone`, `activeMarker`);

-- CreateIndex
CREATE INDEX `verification_otps_email_usedAt_createdAt_idx` ON `verification_otps`(`email`, `usedAt`, `createdAt` DESC);

-- AddForeignKey
ALTER TABLE `phone_otp_challenges` ADD CONSTRAINT `phone_otp_challenges_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exams` ADD CONSTRAINT `exams_archivedById_fkey` FOREIGN KEY (`archivedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exams` ADD CONSTRAINT `exams_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `subjects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_archive_events` ADD CONSTRAINT `exam_archive_events_examId_fkey` FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_archive_events` ADD CONSTRAINT `exam_archive_events_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_bookmarks` ADD CONSTRAINT `exam_bookmarks_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_bookmarks` ADD CONSTRAINT `exam_bookmarks_examId_fkey` FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Safe Data Backfill: precompute question counts, attempt summary stats, and phone verification timestamps
UPDATE `exams` e
SET `questionCount` = (
    SELECT COUNT(*) FROM `exam_questions` eq WHERE eq.`examId` = e.`id`
);

UPDATE `exams` e
LEFT JOIN (
    SELECT
        `examId`,
        COUNT(*) AS `totalCnt`,
        SUM(CASE WHEN `isRanked` = 1 THEN 1 ELSE 0 END) AS `rankedCnt`,
        ROUND(AVG(`finalScoreCenti`)) AS `avgScore`,
        MAX(`finalScoreCenti`) AS `topScore`
    FROM `exam_attempts`
    WHERE `status` IN ('SUBMITTED', 'AUTO_SUBMITTED')
    GROUP BY `examId`
) stats ON stats.`examId` = e.`id`
SET
    e.`totalAttempts` = COALESCE(stats.`totalCnt`, 0),
    e.`rankedAttempts` = COALESCE(stats.`rankedCnt`, 0),
    e.`avgScoreCenti` = COALESCE(stats.`avgScore`, 0),
    e.`topScoreCenti` = COALESCE(stats.`topScore`, 0),
    e.`archivedAt` = CASE WHEN e.`status` = 'ARCHIVED' AND e.`archivedAt` IS NULL THEN e.`updatedAt` ELSE e.`archivedAt` END;

UPDATE `users`
SET `phoneVerifiedAt` = COALESCE(`phoneVerifiedAt`, `createdAt`)
WHERE `phone` IS NOT NULL AND `phone` <> '';
