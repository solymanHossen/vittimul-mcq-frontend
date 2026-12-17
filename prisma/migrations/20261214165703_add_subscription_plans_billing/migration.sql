-- CreateTable
CREATE TABLE `subscription_plans` (
    `id` VARCHAR(30) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `slug` VARCHAR(60) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `tagline` VARCHAR(200) NOT NULL DEFAULT '',
    `description` TEXT NULL,
    `tier` ENUM('FREE', 'PRO', 'ULTIMATE') NOT NULL DEFAULT 'FREE',
    `badgeText` VARCHAR(60) NULL,
    `accentColor` VARCHAR(16) NOT NULL DEFAULT '#2563EB',
    `monthlyPricePaisa` INTEGER NOT NULL DEFAULT 0,
    `quarterlyPricePaisa` INTEGER NOT NULL DEFAULT 0,
    `yearlyPricePaisa` INTEGER NOT NULL DEFAULT 0,
    `lifetimePricePaisa` INTEGER NOT NULL DEFAULT 0,
    `currency` VARCHAR(8) NOT NULL DEFAULT 'BDT',
    `dailyExamLimit` INTEGER NULL,
    `dailyAiTutorLimit` INTEGER NULL,
    `maxFriendChallengesPerDay` INTEGER NULL,
    `canAccessPremiumQuestionBank` BOOLEAN NOT NULL DEFAULT false,
    `canAccessLiveModelTests` BOOLEAN NOT NULL DEFAULT true,
    `canAccessDetailedAnalytics` BOOLEAN NOT NULL DEFAULT false,
    `canAccessCustomDrills` BOOLEAN NOT NULL DEFAULT true,
    `canAccessPrioritySupport` BOOLEAN NOT NULL DEFAULT false,
    `adFree` BOOLEAN NOT NULL DEFAULT false,
    `features` JSON NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isPopular` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `subscription_plans_code_key`(`code`),
    UNIQUE INDEX `subscription_plans_slug_key`(`slug`),
    INDEX `subscription_plans_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    INDEX `subscription_plans_tier_idx`(`tier`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `promo_coupons` (
    `id` VARCHAR(30) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `discountType` ENUM('PERCENT', 'FIXED_PAISA') NOT NULL DEFAULT 'PERCENT',
    `discountValue` INTEGER NOT NULL,
    `minOrderPaisa` INTEGER NOT NULL DEFAULT 0,
    `maxDiscountPaisa` INTEGER NULL,
    `applicablePlanCodes` JSON NULL,
    `maxRedemptions` INTEGER NULL,
    `maxPerUser` INTEGER NOT NULL DEFAULT 1,
    `redeemedCount` INTEGER NOT NULL DEFAULT 0,
    `startsAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdById` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `promo_coupons_code_key`(`code`),
    INDEX `promo_coupons_isActive_expiresAt_idx`(`isActive`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_subscriptions` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `planId` VARCHAR(30) NOT NULL,
    `status` ENUM('ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
    `billingCycle` ENUM('MONTHLY', 'QUARTERLY', 'YEARLY', 'LIFETIME') NOT NULL DEFAULT 'MONTHLY',
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `currentPeriodStart` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `currentPeriodEnd` DATETIME(3) NULL,
    `cancelAtPeriodEnd` BOOLEAN NOT NULL DEFAULT false,
    `cancelledAt` DATETIME(3) NULL,
    `autoRenew` BOOLEAN NOT NULL DEFAULT false,
    `sourceOrderId` VARCHAR(30) NULL,
    `grantedById` VARCHAR(30) NULL,
    `notes` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_subscriptions_sourceOrderId_key`(`sourceOrderId`),
    INDEX `user_subscriptions_userId_status_currentPeriodEnd_idx`(`userId`, `status`, `currentPeriodEnd`),
    INDEX `user_subscriptions_planId_status_idx`(`planId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_orders` (
    `id` VARCHAR(30) NOT NULL,
    `invoiceNumber` VARCHAR(40) NOT NULL,
    `idempotencyKey` VARCHAR(80) NULL,
    `userId` VARCHAR(30) NOT NULL,
    `planId` VARCHAR(30) NOT NULL,
    `couponId` VARCHAR(30) NULL,
    `billingCycle` ENUM('MONTHLY', 'QUARTERLY', 'YEARLY', 'LIFETIME') NOT NULL,
    `paymentMethod` ENUM('BKASH', 'NAGAD', 'ROCKET', 'SSLCOMMERZ', 'FREE_TIER', 'PROMO_FULL', 'ADMIN_GRANT') NOT NULL,
    `status` ENUM('PENDING', 'UNDER_REVIEW', 'PAID', 'REJECTED', 'REFUNDED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `subtotalPaisa` INTEGER NOT NULL,
    `discountPaisa` INTEGER NOT NULL DEFAULT 0,
    `finalAmountPaisa` INTEGER NOT NULL,
    `currency` VARCHAR(8) NOT NULL DEFAULT 'BDT',
    `senderNumber` VARCHAR(24) NULL,
    `transactionId` VARCHAR(80) NULL,
    `paymentNote` VARCHAR(300) NULL,
    `gatewayName` VARCHAR(40) NULL,
    `gatewayReference` VARCHAR(120) NULL,
    `gatewayPayloadHash` VARCHAR(64) NULL,
    `reviewedById` VARCHAR(30) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` VARCHAR(300) NULL,
    `paidAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payment_orders_invoiceNumber_key`(`invoiceNumber`),
    UNIQUE INDEX `payment_orders_idempotencyKey_key`(`idempotencyKey`),
    UNIQUE INDEX `payment_orders_transactionId_key`(`transactionId`),
    UNIQUE INDEX `payment_orders_gatewayReference_key`(`gatewayReference`),
    INDEX `payment_orders_userId_createdAt_idx`(`userId`, `createdAt` DESC),
    INDEX `payment_orders_status_createdAt_idx`(`status`, `createdAt` DESC),
    INDEX `payment_orders_couponId_userId_idx`(`couponId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_webhook_events` (
    `id` VARCHAR(30) NOT NULL,
    `provider` VARCHAR(40) NOT NULL,
    `eventId` VARCHAR(120) NOT NULL,
    `orderId` VARCHAR(30) NULL,
    `signatureValid` BOOLEAN NOT NULL DEFAULT false,
    `processed` BOOLEAN NOT NULL DEFAULT false,
    `payload` JSON NOT NULL,
    `errorMessage` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `payment_webhook_events_eventId_key`(`eventId`),
    INDEX `payment_webhook_events_provider_createdAt_idx`(`provider`, `createdAt` DESC),
    INDEX `payment_webhook_events_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `promo_coupons` ADD CONSTRAINT `promo_coupons_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_subscriptions` ADD CONSTRAINT `user_subscriptions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_subscriptions` ADD CONSTRAINT `user_subscriptions_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `subscription_plans`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_subscriptions` ADD CONSTRAINT `user_subscriptions_sourceOrderId_fkey` FOREIGN KEY (`sourceOrderId`) REFERENCES `payment_orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_subscriptions` ADD CONSTRAINT `user_subscriptions_grantedById_fkey` FOREIGN KEY (`grantedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_orders` ADD CONSTRAINT `payment_orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_orders` ADD CONSTRAINT `payment_orders_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `subscription_plans`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_orders` ADD CONSTRAINT `payment_orders_couponId_fkey` FOREIGN KEY (`couponId`) REFERENCES `promo_coupons`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_orders` ADD CONSTRAINT `payment_orders_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
