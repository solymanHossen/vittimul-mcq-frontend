-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NULL,
    `email` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(24) NULL,
    `activeMarker` BOOLEAN NULL DEFAULT true,
    `passwordHash` VARCHAR(255) NOT NULL,
    `role` ENUM('USER', 'STUDENT', 'TEACHER', 'INSTRUCTOR', 'MODERATOR', 'ADMIN', 'SUPER_ADMIN') NOT NULL DEFAULT 'STUDENT',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `emailVerified` BOOLEAN NOT NULL DEFAULT false,
    `emailVerifiedAt` DATETIME(3) NULL,
    `tokenVersion` INTEGER NOT NULL DEFAULT 0,
    `failedLoginAttempts` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(3) NULL,
    `targetTrack` ENUM('BCS', 'NTRCA', 'BANK', 'PRIMARY', 'GENERAL') NOT NULL DEFAULT 'BCS',
    `categoryId` VARCHAR(30) NULL,
    `dailyGoalMin` SMALLINT NOT NULL DEFAULT 30,
    `streakDays` SMALLINT NOT NULL DEFAULT 0,
    `contributorPoints` INTEGER NOT NULL DEFAULT 0,
    `disabledAt` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `lastActiveAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_phone_idx`(`phone`),
    INDEX `users_role_deletedAt_idx`(`role`, `deletedAt`),
    INDEX `users_isActive_role_deletedAt_idx`(`isActive`, `role`, `deletedAt`),
    INDEX `users_targetTrack_deletedAt_idx`(`targetTrack`, `deletedAt`),
    INDEX `users_categoryId_deletedAt_idx`(`categoryId`, `deletedAt`),
    INDEX `users_isActive_deletedAt_contributorPoints_idx`(`isActive`, `deletedAt`, `contributorPoints` DESC),
    UNIQUE INDEX `users_email_activeMarker_key`(`email`, `activeMarker`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` VARCHAR(30) NOT NULL,
    `jti` VARCHAR(128) NOT NULL,
    `familyId` VARCHAR(128) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `refresh_tokens_jti_key`(`jti`),
    INDEX `refresh_tokens_userId_idx`(`userId`),
    INDEX `refresh_tokens_familyId_idx`(`familyId`),
    INDEX `refresh_tokens_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `verification_otps` (
    `id` VARCHAR(30) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `otpHash` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `verification_otps_email_usedAt_idx`(`email`, `usedAt`),
    INDEX `verification_otps_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_reset_tokens` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `password_reset_tokens_tokenHash_key`(`tokenHash`),
    INDEX `password_reset_tokens_userId_usedAt_idx`(`userId`, `usedAt`),
    INDEX `password_reset_tokens_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auth_sessions` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `refreshTokenHash` CHAR(64) NOT NULL,
    `familyId` VARCHAR(64) NOT NULL,
    `userAgent` VARCHAR(255) NULL,
    `ipHash` CHAR(64) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `replacedById` VARCHAR(30) NULL,
    `lastUsedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `auth_sessions_refreshTokenHash_key`(`refreshTokenHash`),
    UNIQUE INDEX `auth_sessions_replacedById_key`(`replacedById`),
    INDEX `auth_sessions_userId_revokedAt_idx`(`userId`, `revokedAt`),
    INDEX `auth_sessions_familyId_idx`(`familyId`),
    INDEX `auth_sessions_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auth_challenges` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `purpose` ENUM('VERIFY_EMAIL', 'RESET_PASSWORD', 'LOGIN_OTP') NOT NULL,
    `secretHash` VARCHAR(255) NOT NULL,
    `failedAttempts` TINYINT NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(3) NOT NULL,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `auth_challenges_userId_purpose_expiresAt_idx`(`userId`, `purpose`, `expiresAt`),
    INDEX `auth_challenges_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subjects` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(150) NOT NULL,
    `activeMarker` BOOLEAN NULL DEFAULT true,
    `order` SMALLINT NOT NULL DEFAULT 0,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `subjects_deletedAt_order_idx`(`deletedAt`, `order`),
    UNIQUE INDEX `subjects_name_activeMarker_key`(`name`, `activeMarker`),
    UNIQUE INDEX `subjects_slug_activeMarker_key`(`slug`, `activeMarker`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `topics` (
    `id` VARCHAR(30) NOT NULL,
    `subjectId` VARCHAR(30) NOT NULL,
    `parentId` VARCHAR(30) NULL,
    `name` VARCHAR(160) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `activeMarker` BOOLEAN NULL DEFAULT true,
    `description` TEXT NULL,
    `order` SMALLINT NOT NULL DEFAULT 0,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `topics_subjectId_deletedAt_order_idx`(`subjectId`, `deletedAt`, `order`),
    INDEX `topics_parentId_idx`(`parentId`),
    UNIQUE INDEX `topics_slug_activeMarker_key`(`slug`, `activeMarker`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `topic_prerequisites` (
    `topicId` VARCHAR(30) NOT NULL,
    `prerequisiteId` VARCHAR(30) NOT NULL,

    INDEX `topic_prerequisites_prerequisiteId_idx`(`prerequisiteId`),
    PRIMARY KEY (`topicId`, `prerequisiteId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `video_lessons` (
    `id` VARCHAR(30) NOT NULL,
    `youtubeVideoId` VARCHAR(20) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `durationSec` INTEGER NOT NULL DEFAULT 0,
    `topicId` VARCHAR(30) NULL,
    `publishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `video_lessons_youtubeVideoId_key`(`youtubeVideoId`),
    INDEX `video_lessons_topicId_idx`(`topicId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `confusion_groups` (
    `id` VARCHAR(30) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `comparisonNote` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_sources` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `track` ENUM('BCS', 'NTRCA', 'BANK', 'PRIMARY', 'GENERAL') NOT NULL DEFAULT 'BCS',
    `year` SMALLINT NULL,

    UNIQUE INDEX `exam_sources_name_key`(`name`),
    INDEX `exam_sources_track_year_idx`(`track`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `questions` (
    `id` VARCHAR(30) NOT NULL,
    `topicId` VARCHAR(30) NOT NULL,
    `videoId` VARCHAR(30) NULL,
    `videoStartSec` INTEGER NULL,
    `videoEndSec` INTEGER NULL,
    `isVideoCheckpoint` BOOLEAN NOT NULL DEFAULT false,
    `confusionGroupId` VARCHAR(30) NULL,
    `statement` TEXT NOT NULL,
    `explanation` TEXT NULL,
    `difficulty` TINYINT NOT NULL DEFAULT 2,
    `contentHash` CHAR(64) NULL,
    `activeMarker` BOOLEAN NULL DEFAULT true,
    `status` ENUM('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `latestVersion` INTEGER NOT NULL DEFAULT 0,
    `createdById` VARCHAR(30) NULL,
    `reviewedById` VARCHAR(30) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `questions_topicId_status_deletedAt_difficulty_idx`(`topicId`, `status`, `deletedAt`, `difficulty`),
    INDEX `questions_videoId_isVideoCheckpoint_videoStartSec_idx`(`videoId`, `isVideoCheckpoint`, `videoStartSec`),
    INDEX `questions_confusionGroupId_idx`(`confusionGroupId`),
    INDEX `questions_status_deletedAt_idx`(`status`, `deletedAt`),
    INDEX `questions_status_deletedAt_createdAt_idx`(`status`, `deletedAt`, `createdAt` DESC),
    INDEX `questions_createdById_idx`(`createdById`),
    INDEX `questions_reviewedById_idx`(`reviewedById`),
    UNIQUE INDEX `questions_contentHash_activeMarker_key`(`contentHash`, `activeMarker`),
    FULLTEXT INDEX `questions_statement_idx`(`statement`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `question_stats` (
    `questionId` VARCHAR(30) NOT NULL,
    `totalAttempts` INTEGER NOT NULL DEFAULT 0,
    `totalCorrect` INTEGER NOT NULL DEFAULT 0,
    `totalTimeSec` BIGINT NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`questionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `options` (
    `id` VARCHAR(30) NOT NULL,
    `questionId` VARCHAR(30) NOT NULL,
    `optionKey` VARCHAR(16) NOT NULL,
    `label` TEXT NOT NULL,
    `explanation` TEXT NULL,
    `isCorrect` BOOLEAN NOT NULL DEFAULT false,
    `order` TINYINT NOT NULL DEFAULT 0,

    INDEX `options_questionId_order_idx`(`questionId`, `order`),
    UNIQUE INDEX `options_questionId_optionKey_key`(`questionId`, `optionKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `question_exam_sources` (
    `questionId` VARCHAR(30) NOT NULL,
    `examSourceId` VARCHAR(30) NOT NULL,

    INDEX `question_exam_sources_examSourceId_idx`(`examSourceId`),
    PRIMARY KEY (`questionId`, `examSourceId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `question_revisions` (
    `id` VARCHAR(30) NOT NULL,
    `questionId` VARCHAR(30) NOT NULL,
    `version` INTEGER NOT NULL,
    `statement` TEXT NOT NULL,
    `explanation` TEXT NULL,
    `options` JSON NOT NULL,
    `metadata` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `question_revisions_questionId_version_key`(`questionId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exams` (
    `id` VARCHAR(30) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `activeMarker` BOOLEAN NULL DEFAULT true,
    `type` ENUM('PRACTICE', 'LIVE_MODEL_TEST', 'FIX_IT_CUSTOM', 'FRIEND_CHALLENGE', 'MICRO_DRILL') NOT NULL DEFAULT 'PRACTICE',
    `visibility` ENUM('PUBLIC', 'PRIVATE') NOT NULL DEFAULT 'PUBLIC',
    `targetTrack` ENUM('BCS', 'NTRCA', 'BANK', 'PRIMARY', 'GENERAL') NOT NULL DEFAULT 'BCS',
    `categoryId` VARCHAR(30) NULL,
    `status` ENUM('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `latestVersion` INTEGER NOT NULL DEFAULT 0,
    `durationMin` SMALLINT NOT NULL,
    `marksPerCorrectCenti` INTEGER NOT NULL DEFAULT 100,
    `negativeMarkCenti` INTEGER NOT NULL DEFAULT 50,
    `maxAttempts` SMALLINT NULL,
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `shuffleQuestions` BOOLEAN NOT NULL DEFAULT true,
    `shuffleOptions` BOOLEAN NOT NULL DEFAULT true,
    `createdById` VARCHAR(30) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `exams_type_status_deletedAt_startsAt_idx`(`type`, `status`, `deletedAt`, `startsAt`),
    INDEX `exams_status_deletedAt_startsAt_idx`(`status`, `deletedAt`, `startsAt` DESC),
    INDEX `exams_targetTrack_status_deletedAt_idx`(`targetTrack`, `status`, `deletedAt`),
    INDEX `exams_categoryId_status_deletedAt_idx`(`categoryId`, `status`, `deletedAt`),
    INDEX `exams_createdById_idx`(`createdById`),
    UNIQUE INDEX `exams_slug_activeMarker_key`(`slug`, `activeMarker`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_questions` (
    `examId` VARCHAR(30) NOT NULL,
    `questionId` VARCHAR(30) NOT NULL,
    `order` SMALLINT NOT NULL DEFAULT 0,

    INDEX `exam_questions_examId_order_idx`(`examId`, `order`),
    INDEX `exam_questions_questionId_idx`(`questionId`),
    PRIMARY KEY (`examId`, `questionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_revisions` (
    `id` VARCHAR(30) NOT NULL,
    `examId` VARCHAR(30) NOT NULL,
    `version` INTEGER NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `durationMin` SMALLINT NOT NULL,
    `marksPerCorrectCenti` INTEGER NOT NULL,
    `negativeMarkCenti` INTEGER NOT NULL,
    `shuffleQuestions` BOOLEAN NOT NULL,
    `shuffleOptions` BOOLEAN NOT NULL,
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `exam_revisions_examId_version_key`(`examId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_revision_questions` (
    `id` VARCHAR(30) NOT NULL,
    `examRevisionId` VARCHAR(30) NOT NULL,
    `questionRevisionId` VARCHAR(30) NOT NULL,
    `position` SMALLINT NOT NULL,

    INDEX `exam_revision_questions_questionRevisionId_idx`(`questionRevisionId`),
    UNIQUE INDEX `exam_revision_questions_examRevisionId_position_key`(`examRevisionId`, `position`),
    UNIQUE INDEX `exam_revision_questions_examRevisionId_questionRevisionId_key`(`examRevisionId`, `questionRevisionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `friend_challenges` (
    `id` VARCHAR(30) NOT NULL,
    `hostId` VARCHAR(30) NOT NULL,
    `examId` VARCHAR(30) NOT NULL,
    `examRevisionId` VARCHAR(30) NOT NULL,
    `inviteCode` VARCHAR(32) NOT NULL,
    `status` ENUM('OPEN', 'CLOSED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `friend_challenges_inviteCode_key`(`inviteCode`),
    INDEX `friend_challenges_hostId_status_idx`(`hostId`, `status`),
    INDEX `friend_challenges_examId_idx`(`examId`),
    INDEX `friend_challenges_examRevisionId_idx`(`examRevisionId`),
    INDEX `friend_challenges_status_expiresAt_idx`(`status`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `challenge_participants` (
    `challengeId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `joinedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `challenge_participants_userId_idx`(`userId`),
    PRIMARY KEY (`challengeId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_attempts` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `examId` VARCHAR(30) NOT NULL,
    `examRevisionId` VARCHAR(30) NOT NULL,
    `challengeId` VARCHAR(30) NULL,
    `attemptNumber` SMALLINT NOT NULL DEFAULT 1,
    `isRanked` BOOLEAN NOT NULL DEFAULT true,
    `activeSlot` VARCHAR(64) NULL,
    `lockVersion` INTEGER NOT NULL DEFAULT 0,
    `scoringVersion` VARCHAR(32) NOT NULL DEFAULT 'v1',
    `status` ENUM('IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED') NOT NULL DEFAULT 'IN_PROGRESS',
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `submittedAt` DATETIME(3) NULL,
    `durationSec` INTEGER NOT NULL DEFAULT 0,
    `totalCorrect` SMALLINT NOT NULL DEFAULT 0,
    `totalWrong` SMALLINT NOT NULL DEFAULT 0,
    `totalSkipped` SMALLINT NOT NULL DEFAULT 0,
    `finalScoreCenti` INTEGER NOT NULL DEFAULT 0,
    `whatIfNoGuessScoreCenti` INTEGER NOT NULL DEFAULT 0,
    `secondThoughtLossCenti` INTEGER NOT NULL DEFAULT 0,
    `tabSwitchCount` SMALLINT NOT NULL DEFAULT 0,
    `proctoringEvents` JSON NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `exam_attempts_activeSlot_key`(`activeSlot`),
    INDEX `exam_attempts_userId_examId_status_expiresAt_idx`(`userId`, `examId`, `status`, `expiresAt`),
    INDEX `exam_attempts_examId_status_isRanked_finalScoreCenti_duratio_idx`(`examId`, `status`, `isRanked`, `finalScoreCenti` DESC, `durationSec` ASC),
    INDEX `exam_attempts_challengeId_status_finalScoreCenti_durationSec_idx`(`challengeId`, `status`, `finalScoreCenti` DESC, `durationSec` ASC),
    INDEX `exam_attempts_userId_startedAt_idx`(`userId`, `startedAt` DESC),
    INDEX `exam_attempts_userId_status_submittedAt_idx`(`userId`, `status`, `submittedAt` DESC),
    INDEX `exam_attempts_status_expiresAt_idx`(`status`, `expiresAt`),
    INDEX `exam_attempts_examRevisionId_idx`(`examRevisionId`),
    UNIQUE INDEX `exam_attempts_userId_examId_attemptNumber_key`(`userId`, `examId`, `attemptNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attempt_questions` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `attemptId` VARCHAR(30) NOT NULL,
    `revisionQuestionId` VARCHAR(30) NOT NULL,
    `position` SMALLINT NOT NULL,
    `optionOrder` JSON NOT NULL,
    `selectedOptionKey` VARCHAR(16) NULL,
    `firstSelectedOptionKey` VARCHAR(16) NULL,
    `eliminatedOptionKeys` JSON NULL,
    `confidence` ENUM('SURE', 'GUESSED') NOT NULL DEFAULT 'SURE',
    `isCorrect` BOOLEAN NULL,
    `awardedMarksCenti` INTEGER NOT NULL DEFAULT 0,
    `timeSpentSec` SMALLINT NOT NULL DEFAULT 0,
    `changedCount` SMALLINT NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `attempt_questions_revisionQuestionId_idx`(`revisionQuestionId`),
    UNIQUE INDEX `attempt_questions_attemptId_position_key`(`attemptId`, `position`),
    UNIQUE INDEX `attempt_questions_attemptId_revisionQuestionId_key`(`attemptId`, `revisionQuestionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_question_progress` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `userId` VARCHAR(30) NOT NULL,
    `questionId` VARCHAR(30) NOT NULL,
    `schedulerVersion` VARCHAR(32) NOT NULL DEFAULT 'fsrs-v1',
    `repetitions` SMALLINT NOT NULL DEFAULT 0,
    `intervalDays` SMALLINT NOT NULL DEFAULT 1,
    `easeFactor` DOUBLE NOT NULL DEFAULT 2.5,
    `stability` DOUBLE NOT NULL DEFAULT 0,
    `difficulty` DOUBLE NOT NULL DEFAULT 5.0,
    `mistakeCount` SMALLINT NOT NULL DEFAULT 0,
    `isBookmarked` BOOLEAN NOT NULL DEFAULT false,
    `personalNote` TEXT NULL,
    `nextReviewAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastReviewedAt` DATETIME(3) NULL,
    `lastSeenAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `user_question_progress_userId_nextReviewAt_idx`(`userId`, `nextReviewAt`),
    INDEX `user_question_progress_userId_mistakeCount_idx`(`userId`, `mistakeCount` DESC),
    INDEX `user_question_progress_userId_isBookmarked_idx`(`userId`, `isBookmarked`),
    INDEX `user_question_progress_questionId_idx`(`questionId`),
    UNIQUE INDEX `user_question_progress_userId_questionId_key`(`userId`, `questionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `review_events` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `userId` VARCHAR(30) NOT NULL,
    `questionId` VARCHAR(30) NOT NULL,
    `sourceAttemptQuestionId` BIGINT NULL,
    `eventKey` VARCHAR(64) NOT NULL,
    `rating` TINYINT NOT NULL,
    `schedulerVersion` VARCHAR(32) NOT NULL,
    `beforeState` JSON NOT NULL,
    `afterState` JSON NOT NULL,
    `reviewedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `review_events_sourceAttemptQuestionId_key`(`sourceAttemptQuestionId`),
    UNIQUE INDEX `review_events_eventKey_key`(`eventKey`),
    INDEX `review_events_userId_questionId_reviewedAt_idx`(`userId`, `questionId`, `reviewedAt`),
    INDEX `review_events_questionId_idx`(`questionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_topic_mastery` (
    `userId` VARCHAR(30) NOT NULL,
    `topicId` VARCHAR(30) NOT NULL,
    `totalAnswered` INTEGER NOT NULL DEFAULT 0,
    `totalCorrect` INTEGER NOT NULL DEFAULT 0,
    `totalTimeSec` INTEGER NOT NULL DEFAULT 0,
    `masteryScore` DOUBLE NOT NULL DEFAULT 0,
    `calculatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_topic_mastery_userId_masteryScore_idx`(`userId`, `masteryScore` ASC),
    INDEX `user_topic_mastery_topicId_idx`(`topicId`),
    PRIMARY KEY (`userId`, `topicId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_learning_activity` (
    `userId` VARCHAR(30) NOT NULL,
    `day` DATE NOT NULL,
    `studySec` INTEGER NOT NULL DEFAULT 0,
    `questionsAnswered` SMALLINT NOT NULL DEFAULT 0,
    `reviewsCompleted` SMALLINT NOT NULL DEFAULT 0,

    PRIMARY KEY (`userId`, `day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `question_mnemonics` (
    `id` VARCHAR(30) NOT NULL,
    `questionId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `content` TEXT NOT NULL,
    `upvotesCount` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'REJECTED', 'ARCHIVED') NOT NULL DEFAULT 'IN_REVIEW',
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `question_mnemonics_questionId_status_deletedAt_upvotesCount_idx`(`questionId`, `status`, `deletedAt`, `upvotesCount` DESC),
    INDEX `question_mnemonics_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `question_mnemonic_votes` (
    `mnemonicId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `question_mnemonic_votes_userId_idx`(`userId`),
    PRIMARY KEY (`mnemonicId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `question_reports` (
    `id` VARCHAR(30) NOT NULL,
    `questionId` VARCHAR(30) NOT NULL,
    `reportedById` VARCHAR(30) NOT NULL,
    `resolvedById` VARCHAR(30) NULL,
    `reason` ENUM('WRONG_ANSWER', 'TYPO', 'OUTDATED_INFO', 'BROKEN_TIMESTAMP', 'UNCLEAR_EXPLANATION') NOT NULL,
    `details` TEXT NULL,
    `status` ENUM('PENDING', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `resolutionNote` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolvedAt` DATETIME(3) NULL,

    INDEX `question_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `question_reports_questionId_idx`(`questionId`),
    INDEX `question_reports_reportedById_idx`(`reportedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `userId` VARCHAR(30) NOT NULL,
    `type` VARCHAR(64) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `body` TEXT NOT NULL,
    `data` JSON NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notifications_userId_readAt_createdAt_idx`(`userId`, `readAt`, `createdAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` VARCHAR(30) NOT NULL,
    `timestamp` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `action` VARCHAR(64) NOT NULL,
    `severity` ENUM('INFO', 'WARN', 'CRITICAL') NOT NULL DEFAULT 'INFO',
    `actorUserId` VARCHAR(30) NULL,
    `actorEmail` VARCHAR(191) NULL,
    `ip` VARCHAR(64) NOT NULL,
    `userAgent` VARCHAR(255) NOT NULL,
    `metadata` JSON NOT NULL,

    INDEX `audit_logs_timestamp_idx`(`timestamp`),
    INDEX `audit_logs_action_idx`(`action`),
    INDEX `audit_logs_severity_idx`(`severity`),
    INDEX `audit_logs_actorUserId_idx`(`actorUserId`),
    INDEX `audit_logs_actorEmail_idx`(`actorEmail`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_events` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `actorId` VARCHAR(30) NULL,
    `action` VARCHAR(80) NOT NULL,
    `entityType` VARCHAR(80) NOT NULL,
    `entityId` VARCHAR(64) NULL,
    `requestId` VARCHAR(64) NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_events_entityType_entityId_createdAt_idx`(`entityType`, `entityId`, `createdAt`),
    INDEX `audit_events_actorId_createdAt_idx`(`actorId`, `createdAt`),
    INDEX `audit_events_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_categories` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `code` VARCHAR(32) NOT NULL,
    `brandColor` VARCHAR(16) NOT NULL DEFAULT '#4736e6',
    `brandIcon` VARCHAR(40) NOT NULL DEFAULT 'graduation-cap',
    `description` VARCHAR(255) NULL,
    `order` SMALLINT NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `exam_categories_slug_key`(`slug`),
    UNIQUE INDEX `exam_categories_code_key`(`code`),
    INDEX `exam_categories_isActive_deletedAt_order_idx`(`isActive`, `deletedAt`, `order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `question_bank_folders` (
    `id` VARCHAR(30) NOT NULL,
    `parentId` VARCHAR(30) NULL,
    `categoryId` VARCHAR(30) NULL,
    `name` VARCHAR(160) NOT NULL,
    `slug` VARCHAR(160) NULL,
    `shortCode` VARCHAR(20) NOT NULL,
    `category` VARCHAR(64) NOT NULL,
    `subtitle` VARCHAR(255) NOT NULL,
    `path` VARCHAR(512) NOT NULL DEFAULT '/',
    `depth` TINYINT NOT NULL DEFAULT 0,
    `childFolderCount` SMALLINT NOT NULL DEFAULT 0,
    `paperCount` SMALLINT NOT NULL DEFAULT 0,
    `totalQuestions` INTEGER NOT NULL DEFAULT 0,
    `order` SMALLINT NOT NULL DEFAULT 0,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `question_bank_folders_shortCode_key`(`shortCode`),
    INDEX `question_bank_folders_parentId_deletedAt_order_idx`(`parentId`, `deletedAt`, `order`),
    INDEX `question_bank_folders_categoryId_parentId_deletedAt_order_idx`(`categoryId`, `parentId`, `deletedAt`, `order`),
    INDEX `question_bank_folders_category_parentId_order_idx`(`category`, `parentId`, `order`),
    INDEX `question_bank_folders_slug_idx`(`slug`),
    INDEX `question_bank_folders_path_idx`(`path`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `question_bank_papers` (
    `id` VARCHAR(30) NOT NULL,
    `folderId` VARCHAR(30) NOT NULL,
    `examId` VARCHAR(30) NULL,
    `title` VARCHAR(200) NOT NULL,
    `subtitle` VARCHAR(255) NOT NULL,
    `unitCode` VARCHAR(32) NOT NULL,
    `year` VARCHAR(16) NOT NULL,
    `questionCount` SMALLINT NOT NULL DEFAULT 60,
    `durationMin` SMALLINT NOT NULL DEFAULT 60,
    `sourceTag` VARCHAR(120) NOT NULL,
    `subjectIds` JSON NOT NULL,
    `isPracticeExam` BOOLEAN NOT NULL DEFAULT true,
    `order` SMALLINT NOT NULL DEFAULT 0,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `question_bank_papers_folderId_deletedAt_order_idx`(`folderId`, `deletedAt`, `order`),
    INDEX `question_bank_papers_examId_idx`(`examId`),
    INDEX `question_bank_papers_sourceTag_idx`(`sourceTag`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `battle_matches` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `opponentName` VARCHAR(120) NOT NULL,
    `opponentHandle` VARCHAR(64) NOT NULL,
    `subjectName` VARCHAR(120) NOT NULL,
    `topicName` VARCHAR(160) NOT NULL,
    `questionCount` SMALLINT NOT NULL,
    `userScore` SMALLINT NOT NULL,
    `opponentScore` SMALLINT NOT NULL,
    `outcome` VARCHAR(16) NOT NULL,
    `xpEarned` INTEGER NOT NULL DEFAULT 0,
    `playedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `battle_matches_userId_playedAt_idx`(`userId`, `playedAt` DESC),
    INDEX `battle_matches_userId_outcome_idx`(`userId`, `outcome`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_tutor_sessions` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ai_tutor_sessions_userId_updatedAt_idx`(`userId`, `updatedAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_tutor_messages` (
    `id` VARCHAR(30) NOT NULL,
    `sessionId` VARCHAR(30) NOT NULL,
    `role` VARCHAR(16) NOT NULL,
    `content` TEXT NOT NULL,
    `relatedTopic` VARCHAR(160) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_tutor_messages_sessionId_createdAt_idx`(`sessionId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `community_posts` (
    `id` VARCHAR(30) NOT NULL,
    `authorId` VARCHAR(30) NOT NULL,
    `authorBadge` VARCHAR(64) NOT NULL DEFAULT 'Aspirant',
    `content` TEXT NOT NULL,
    `tags` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `community_posts_createdAt_idx`(`createdAt` DESC),
    INDEX `community_posts_authorId_createdAt_idx`(`authorId`, `createdAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `community_comments` (
    `id` VARCHAR(30) NOT NULL,
    `postId` VARCHAR(30) NOT NULL,
    `authorId` VARCHAR(30) NOT NULL,
    `content` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `community_comments_postId_createdAt_idx`(`postId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `community_post_likes` (
    `postId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `community_post_likes_userId_idx`(`userId`),
    PRIMARY KEY (`postId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `community_post_bookmarks` (
    `postId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `community_post_bookmarks_userId_idx`(`userId`),
    PRIMARY KEY (`postId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `study_reels` (
    `id` VARCHAR(30) NOT NULL,
    `authorId` VARCHAR(30) NOT NULL,
    `subject` VARCHAR(80) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `tip` TEXT NOT NULL,
    `durationLabel` VARCHAR(32) NOT NULL DEFAULT '30s read',
    `views` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `study_reels_createdAt_idx`(`createdAt` DESC),
    INDEX `study_reels_subject_createdAt_idx`(`subject`, `createdAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_follows` (
    `followerId` VARCHAR(30) NOT NULL,
    `followingId` VARCHAR(30) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_follows_followingId_idx`(`followingId`),
    PRIMARY KEY (`followerId`, `followingId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_threads` (
    `id` VARCHAR(30) NOT NULL,
    `ownerId` VARCHAR(30) NOT NULL,
    `participantName` VARCHAR(120) NOT NULL,
    `participantHandle` VARCHAR(64) NOT NULL,
    `participantBadge` VARCHAR(80) NOT NULL,
    `online` BOOLEAN NOT NULL DEFAULT true,
    `isGroup` BOOLEAN NOT NULL DEFAULT false,
    `lastMessagePreview` VARCHAR(255) NOT NULL DEFAULT '',
    `unreadCount` SMALLINT NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_threads_ownerId_updatedAt_idx`(`ownerId`, `updatedAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_messages` (
    `id` VARCHAR(30) NOT NULL,
    `threadId` VARCHAR(30) NOT NULL,
    `senderId` VARCHAR(30) NULL,
    `senderName` VARCHAR(120) NOT NULL,
    `content` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_messages_threadId_createdAt_idx`(`threadId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `exam_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auth_sessions` ADD CONSTRAINT `auth_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auth_challenges` ADD CONSTRAINT `auth_challenges_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `topics` ADD CONSTRAINT `topics_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `subjects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `topics` ADD CONSTRAINT `topics_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `topics`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `topic_prerequisites` ADD CONSTRAINT `topic_prerequisites_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `topics`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `topic_prerequisites` ADD CONSTRAINT `topic_prerequisites_prerequisiteId_fkey` FOREIGN KEY (`prerequisiteId`) REFERENCES `topics`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `video_lessons` ADD CONSTRAINT `video_lessons_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `topics`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `questions` ADD CONSTRAINT `questions_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `topics`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `questions` ADD CONSTRAINT `questions_videoId_fkey` FOREIGN KEY (`videoId`) REFERENCES `video_lessons`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `questions` ADD CONSTRAINT `questions_confusionGroupId_fkey` FOREIGN KEY (`confusionGroupId`) REFERENCES `confusion_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `questions` ADD CONSTRAINT `questions_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `questions` ADD CONSTRAINT `questions_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_stats` ADD CONSTRAINT `question_stats_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `options` ADD CONSTRAINT `options_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_exam_sources` ADD CONSTRAINT `question_exam_sources_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_exam_sources` ADD CONSTRAINT `question_exam_sources_examSourceId_fkey` FOREIGN KEY (`examSourceId`) REFERENCES `exam_sources`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_revisions` ADD CONSTRAINT `question_revisions_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exams` ADD CONSTRAINT `exams_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exams` ADD CONSTRAINT `exams_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `exam_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_questions` ADD CONSTRAINT `exam_questions_examId_fkey` FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_questions` ADD CONSTRAINT `exam_questions_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_revisions` ADD CONSTRAINT `exam_revisions_examId_fkey` FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_revision_questions` ADD CONSTRAINT `exam_revision_questions_examRevisionId_fkey` FOREIGN KEY (`examRevisionId`) REFERENCES `exam_revisions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_revision_questions` ADD CONSTRAINT `exam_revision_questions_questionRevisionId_fkey` FOREIGN KEY (`questionRevisionId`) REFERENCES `question_revisions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `friend_challenges` ADD CONSTRAINT `friend_challenges_hostId_fkey` FOREIGN KEY (`hostId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `friend_challenges` ADD CONSTRAINT `friend_challenges_examId_fkey` FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `friend_challenges` ADD CONSTRAINT `friend_challenges_examRevisionId_fkey` FOREIGN KEY (`examRevisionId`) REFERENCES `exam_revisions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `challenge_participants` ADD CONSTRAINT `challenge_participants_challengeId_fkey` FOREIGN KEY (`challengeId`) REFERENCES `friend_challenges`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `challenge_participants` ADD CONSTRAINT `challenge_participants_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_attempts` ADD CONSTRAINT `exam_attempts_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_attempts` ADD CONSTRAINT `exam_attempts_examId_fkey` FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_attempts` ADD CONSTRAINT `exam_attempts_examRevisionId_fkey` FOREIGN KEY (`examRevisionId`) REFERENCES `exam_revisions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_attempts` ADD CONSTRAINT `exam_attempts_challengeId_fkey` FOREIGN KEY (`challengeId`) REFERENCES `friend_challenges`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attempt_questions` ADD CONSTRAINT `attempt_questions_attemptId_fkey` FOREIGN KEY (`attemptId`) REFERENCES `exam_attempts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attempt_questions` ADD CONSTRAINT `attempt_questions_revisionQuestionId_fkey` FOREIGN KEY (`revisionQuestionId`) REFERENCES `exam_revision_questions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_question_progress` ADD CONSTRAINT `user_question_progress_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_question_progress` ADD CONSTRAINT `user_question_progress_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_events` ADD CONSTRAINT `review_events_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_events` ADD CONSTRAINT `review_events_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_events` ADD CONSTRAINT `review_events_sourceAttemptQuestionId_fkey` FOREIGN KEY (`sourceAttemptQuestionId`) REFERENCES `attempt_questions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_topic_mastery` ADD CONSTRAINT `user_topic_mastery_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_topic_mastery` ADD CONSTRAINT `user_topic_mastery_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `topics`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_learning_activity` ADD CONSTRAINT `daily_learning_activity_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_mnemonics` ADD CONSTRAINT `question_mnemonics_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_mnemonics` ADD CONSTRAINT `question_mnemonics_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_mnemonic_votes` ADD CONSTRAINT `question_mnemonic_votes_mnemonicId_fkey` FOREIGN KEY (`mnemonicId`) REFERENCES `question_mnemonics`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_mnemonic_votes` ADD CONSTRAINT `question_mnemonic_votes_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_reports` ADD CONSTRAINT `question_reports_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `questions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_reports` ADD CONSTRAINT `question_reports_reportedById_fkey` FOREIGN KEY (`reportedById`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_reports` ADD CONSTRAINT `question_reports_resolvedById_fkey` FOREIGN KEY (`resolvedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actorUserId_fkey` FOREIGN KEY (`actorUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_events` ADD CONSTRAINT `audit_events_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_bank_folders` ADD CONSTRAINT `question_bank_folders_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `question_bank_folders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_bank_folders` ADD CONSTRAINT `question_bank_folders_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `exam_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_bank_papers` ADD CONSTRAINT `question_bank_papers_folderId_fkey` FOREIGN KEY (`folderId`) REFERENCES `question_bank_folders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `question_bank_papers` ADD CONSTRAINT `question_bank_papers_examId_fkey` FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `battle_matches` ADD CONSTRAINT `battle_matches_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_tutor_sessions` ADD CONSTRAINT `ai_tutor_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_tutor_messages` ADD CONSTRAINT `ai_tutor_messages_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `ai_tutor_sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_posts` ADD CONSTRAINT `community_posts_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_comments` ADD CONSTRAINT `community_comments_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `community_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_comments` ADD CONSTRAINT `community_comments_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_post_likes` ADD CONSTRAINT `community_post_likes_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `community_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_post_likes` ADD CONSTRAINT `community_post_likes_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_post_bookmarks` ADD CONSTRAINT `community_post_bookmarks_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `community_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `community_post_bookmarks` ADD CONSTRAINT `community_post_bookmarks_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `study_reels` ADD CONSTRAINT `study_reels_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_follows` ADD CONSTRAINT `user_follows_followerId_fkey` FOREIGN KEY (`followerId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_follows` ADD CONSTRAINT `user_follows_followingId_fkey` FOREIGN KEY (`followingId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_threads` ADD CONSTRAINT `chat_threads_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_messages` ADD CONSTRAINT `chat_messages_threadId_fkey` FOREIGN KEY (`threadId`) REFERENCES `chat_threads`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_messages` ADD CONSTRAINT `chat_messages_senderId_fkey` FOREIGN KEY (`senderId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
