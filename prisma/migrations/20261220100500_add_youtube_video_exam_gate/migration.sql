-- AlterTable
ALTER TABLE `exams` ADD COLUMN `minVideoWatchPercent` TINYINT NOT NULL DEFAULT 80,
    ADD COLUMN `requireVideoBeforeExam` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `videoLessonId` VARCHAR(30) NULL;

-- CreateTable
CREATE TABLE `user_video_progress` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `videoLessonId` VARCHAR(30) NOT NULL,
    `watchedSec` INTEGER NOT NULL DEFAULT 0,
    `durationSec` INTEGER NOT NULL DEFAULT 0,
    `lastPositionSec` INTEGER NOT NULL DEFAULT 0,
    `maxReachedSec` INTEGER NOT NULL DEFAULT 0,
    `watchPercent` TINYINT NOT NULL DEFAULT 0,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `user_video_progress_userId_completedAt_idx`(`userId`, `completedAt`),
    INDEX `user_video_progress_videoLessonId_idx`(`videoLessonId`),
    UNIQUE INDEX `user_video_progress_userId_videoLessonId_key`(`userId`, `videoLessonId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `exams_videoLessonId_idx` ON `exams`(`videoLessonId`);

-- AddForeignKey
ALTER TABLE `user_video_progress` ADD CONSTRAINT `user_video_progress_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_video_progress` ADD CONSTRAINT `user_video_progress_videoLessonId_fkey` FOREIGN KEY (`videoLessonId`) REFERENCES `video_lessons`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exams` ADD CONSTRAINT `exams_videoLessonId_fkey` FOREIGN KEY (`videoLessonId`) REFERENCES `video_lessons`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

