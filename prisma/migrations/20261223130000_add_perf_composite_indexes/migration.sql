-- CreateIndex
CREATE INDEX `exam_attempts_merit_rank_idx` ON `exam_attempts`(`examId`, `isRanked`, `status`, `finalScoreCenti` DESC, `durationSec` ASC, `submittedAt` ASC);

-- CreateIndex
CREATE INDEX `user_question_progress_bookmarks_idx` ON `user_question_progress`(`userId`, `isBookmarked`, `updatedAt` DESC);

-- CreateIndex
CREATE INDEX `ai_tutor_messages_sessionId_role_createdAt_idx` ON `ai_tutor_messages`(`sessionId`, `role`, `createdAt`);

-- CreateIndex
CREATE INDEX `payment_orders_userId_status_idx` ON `payment_orders`(`userId`, `status`);

-- CreateIndex
CREATE INDEX `payment_orders_userId_couponId_status_idx` ON `payment_orders`(`userId`, `couponId`, `status`);
