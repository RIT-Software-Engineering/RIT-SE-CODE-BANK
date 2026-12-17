CREATE TABLE ResourcePage (
    id INTEGER NOT NULL DEFAULT 1,
    publishedContent JSON NOT NULL,
    draftContent JSON NULL,
    revision INTEGER NOT NULL DEFAULT 0,
    updatedAt DATETIME(3) NOT NULL,
    publishedAt DATETIME(3) NULL,
    PRIMARY KEY (id)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Preserve the original Resources page, including its display order.
INSERT INTO ResourcePage (id, publishedContent, updatedAt, publishedAt)
VALUES (1, '{
  "categories": [
    {
      "id": "general",
      "name": "General Resources",
      "resources": [
        {
          "id": "student-employment",
          "title": "RIT Student Employment Website",
          "description": "RIT''s Student Employment Office supports students throughout their on‑campus job experience, from hiring to understanding payroll, timesheets, and employment policies. Learn about RIT''s hiring policies on their website.",
          "link": "https://www.rit.edu/careerservices/students/on-campus-employment"
        },
        {
          "id": "training",
          "title": "Training Website",
          "description": "Access information about the mandatory trainings all Teachers Assistants have to complete through RIT''s training website. ",
          "link": "https://www.rit.edu/fa/compliance/training-and-education"
        },
        {
          "id": "title-ix",
          "title": "Title IX",
          "description": "RIT''s Title IX Office is a neutral entity, dedicated to maintaining a safe and inclusive environment that is free from harassment and discrimination against any member of the RIT Community on the basis of their sex or gender.",
          "link": "https://www.rit.edu/fa/compliance/title-ix-home"
        },
        {
          "id": "employee-rights",
          "title": "Employee Rights",
          "description": "Learn about your rights as an worker.",
          "link": "https://www.justice.gov/crt/immigrant-and-employee-rights-section"
        },
        {
          "id": "workday",
          "title": "Workday",
          "description": "Access RIT''s Workday portal to view student employment opportunities and manage your employment information.",
          "link": "https://workday.rit.edu"
        }
      ]
    }
  ]
}', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));
