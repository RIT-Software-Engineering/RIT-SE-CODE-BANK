import express from "express";
import cors from "cors";

import userRoutes from "./routes/users";
import projectRoutes from "./routes/projects";
import assessmentRoutes from "./routes/assessments";
import formRoutes from "./routes/forms";
import journalRoutes from "./routes/journals";
import notificationRoutes from "./routes/notifications";
import { startAssessmentReminderScheduler } from "./utils/assessmentReminderScheduler";

const app = express();
const PORT = process.env.PORT || 3006;

app.use(express.json());

const CORS_ORIGIN =
    process.env.CORS_ORIGIN || "http://localhost:3000"; // Default to localhost if not set
// Allow requests from frontend
app.use(
    cors({
        origin: CORS_ORIGIN,
        credentials: true, // if you send cookies or auth headers
    })
);

// -------------------------------------------------------
// ROUTES
// -------------------------------------------------------
app.use("/users", userRoutes);
app.use("/projects", projectRoutes);
app.use("/assessments", assessmentRoutes);
app.use("/forms", formRoutes);
app.use("/journals", journalRoutes);
app.use("/notifications", notificationRoutes);

if (process.env.ENABLE_ASSESSMENT_REMINDER_SCHEDULER === "true") {
    startAssessmentReminderScheduler();
} else {
    console.log("[assessment-reminders] Scheduler disabled by configurationn.");
}

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
