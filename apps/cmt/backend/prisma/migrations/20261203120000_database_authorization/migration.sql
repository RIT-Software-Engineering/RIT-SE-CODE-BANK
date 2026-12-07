-- Run the identity audit and normalize reviewed emails before applying this migration.
-- Existing IDs and all course/enrollment/teaching relationships are preserved.
ALTER TABLE `professors`
    ADD COLUMN `canCreateCourses` BOOLEAN NOT NULL DEFAULT false,
    MODIFY `email` VARCHAR(254) NOT NULL,
    ADD UNIQUE INDEX `professors_email_key` (`email`);
