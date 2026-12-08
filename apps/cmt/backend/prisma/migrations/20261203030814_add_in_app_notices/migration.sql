-- CreateTable
CREATE TABLE `InAppNotice` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` VARCHAR(191) NOT NULL,
    `courseId` INTEGER NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `message` VARCHAR(500) NOT NULL,
    `link` VARCHAR(191) NOT NULL,
    `notificationId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `readAt` DATETIME(3) NULL,
    `hiddenAt` DATETIME(3) NULL,

    INDEX `InAppNotice_userId_hiddenAt_createdAt_idx`(`userId`, `hiddenAt`, `createdAt`),
    UNIQUE INDEX `InAppNotice_userId_notificationId_type_key`(`userId`, `notificationId`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `InAppNotice` ADD CONSTRAINT `InAppNotice_notificationId_fkey` FOREIGN KEY (`notificationId`) REFERENCES `Notification`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
