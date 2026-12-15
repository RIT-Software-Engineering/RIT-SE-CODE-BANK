import { Router } from "express";
const router = Router();
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/**
 * Get all prerequisite courses
 * @param {Object} req - The request object
 * @param {Object} res - The response object
 */
router.get("/", async (req, res) => {
  try {
    const semesters = await prisma.courses.findMany();
    res.status(200).json(semesters);
  } catch (error) {
    console.error("Error fetching courses: ", error);
    res.status(500).json({
      message: "Error fetching courses.",
      error: error.message,
    });
  }
});

/**
 * Create a new course
 * @param {Object} req - The request object
 * @param {Object} res - The response object
 */
router.post("/", async (req, res) => {
  const { name } = req.body;
  try {
    const newCourse = await prisma.courses.create({
      data: { name },
    });
    res.status(200).json({
      message: "New course created.",
      courses: newCourse,
    });
  } catch (error) {
    console.error("Error creating course: ", error);
    res.status(500).json({ message: "Error creating course", error: error.message });
  }
});

/**
 * Get a specific course
 * @param {Object} req - The request object
 * @param {Object} res - The response object
 */
router.get("/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const course = await prisma.courses.findUnique({
      where: { id: Number(id) },
    });
    res.status(200).json(course);
  } catch (error) {
    console.error("Error getting specified course: ", error);
    res.status(500).json({
      message: "Error getting specified course",
      error: error.message,
    });
  }
});

/**
 * Delete a specific course
 * @param {Object} req - The request object
 * @param {Object} res - The response object
 */
router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.courses.delete({
      where: { id: Number(id) },
    });
    res.status(200).json({ message: "Course deleted." });
  } catch (error) {
    console.error("Error deleting course: ", error);
    res.status(500).json({ message: "Error deleting course", error: error.message });
  }
});

export default router;