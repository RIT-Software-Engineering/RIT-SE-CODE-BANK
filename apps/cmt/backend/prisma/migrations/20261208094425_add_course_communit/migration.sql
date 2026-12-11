/*
  Warnings:

  - A unique constraint covering the columns `[communityId]` on the table `Course` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE `Course` ADD COLUMN `communityId` INTEGER NULL,
    ADD COLUMN `communityManagerId` INTEGER NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Course_communityId_key` ON `Course`(`communityId`);
