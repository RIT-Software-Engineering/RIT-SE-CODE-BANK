// prisma/seed.ts
import { PrismaClient, InquiryType } from "@prisma/client";
import { connect } from "http2";

const prisma = new PrismaClient();

async function main() {
    // Skip seeding if the database already contains users.
    const existingUsers = await prisma.user.count();
    if (existingUsers > 0) {
        console.log("Database already seeded. Skipping seeding.");
        return;
    }

    // ----------------------------------------------------
    // USERS
    // ----------------------------------------------------

    const userData = [
        { name: "Alice", email: "alice@rit.edu" },
        { name: "Bob", email: "bob@rit.edu" },
        { name: "Charlie", email: "charlie@rit.edu" },
        { name: "Diana", email: "diana@rit.edu" },
        { name: "Ethan", email: "ethan@rit.edu" },
        { name: "Fiona", email: "fiona@rit.edu" },
        { name: "George", email: "george@rit.edu" },
        { name: "Hannah", email: "hannah@rit.edu" },
        { name: "Ivan", email: "ivan@rit.edu" },
        { name: "Julia", email: "julia@rit.edu" },
        { name: "Zebra", email: "zebra@rit.edu" },
        { name: "Nate", email: "nas2038@rit.edu" },
        { name: "Owen", email: "onl3281@rit.edu" },
        { name: "Isaac", email: "ib1808@rit.edu" },
    ];

    const users = await Promise.all(
        userData.map((u) => prisma.user.create({ data: u }))
    );

    // Give 'em all journals
    await Promise.all(
        users.map(({ id }) => prisma.journal.create({ data: { userId: id } }))
    );

    const [
        alice,
        bob,
        charlie,
        diana,
        ethan,
        fiona,
        george,
        hannah,
        ivan,
        julia,
        zebra,
        nate,
        owen,
        isaac,
    ] = users;

    // ----------------------------------------------------
    // PROJECTS
    // ----------------------------------------------------

    const project262 = await prisma.project.create({
        data: {
            name: "SWEN-262",
            description: "NutriApp semester project for SWEN-261",
            overseer: {
                connect: {
                    id: zebra.id,
                },
            },
            peers: {
                connect: [{ id: alice.id }, { id: bob.id }, { id: hannah.id }],
            },
        },
    });

    const project444 = await prisma.project.create({
        data: {
            name: "SWEN-444",
            description: "UI/UX semester project for SWEN-444",
            overseer: {
                connect: {
                    id: zebra.id,
                },
            },
            peers: {
                connect: [
                    { id: alice.id },
                    { id: charlie.id },
                    { id: ivan.id },
                ],
            },
        },
    });

    // ----------------------------------------------------
    // ASSESSMENTS
    // ----------------------------------------------------

    // First make Inquiries
    const inquiryData = [
        {
            type: InquiryType.FREE_RESPONSE,
            question: "What was this peer's biggest strength?",
        },
        {
            type: InquiryType.RATING,
            question: "How would you rate this peer's communication?",
            scale: 5,
            labels: "Poor;Excellent",
        },
        {
            type: InquiryType.RUBRIC,
            question: "Evaluate the following aspects:",
            options: "Poor;Fair;Good;Excellent",
            rows: {
                create: [{ label: "Clarity" }, { label: "Teamwork" }],
            },
        },
    ];

    const inquiries = await Promise.all(
        inquiryData.map((i) => prisma.inquiry.create({ data: i }))
    );

    // Then Feedback Form
    const feedbackForm = await prisma.feedbackForm.create({
        data: {
            name: "Basic Form",
            inquiries: {
                create: [
                    { index: 0, inquiry: { connect: { id: inquiries[0].id } } },
                    { index: 1, inquiry: { connect: { id: inquiries[1].id } } },
                    { index: 2, inquiry: { connect: { id: inquiries[2].id } } },
                ],
            },
        },
    });

    // Then Assessments
    function daysFromToday(days: number): Date {
        const today = new Date();
        today.setHours(0, 0, 0);
        today.setDate(today.getDate() + days);
        return today;
    }

    const assessmentData = [
        {
            project: {
                connect: { id: project262.id },
            },
            name: "Sprint 1 Review",
            description:
                "A beginning-of-the-semester peer evaluation to assess teamwork, communication, and individual contributions during the first half of the spring term.",
            receivers: {
                connect: [alice, bob, hannah].map((u) => ({
                    id: u.id,
                })),
            },
            responders: {
                connect: [alice, bob, hannah].map((u) => ({
                    id: u.id,
                })),
            },
            startDate: daysFromToday(-9),
            dueDate: daysFromToday(-2),
            feedbackForm: {
                connect: { id: feedbackForm.id },
            },
        },
        {
            project: {
                connect: { id: project262.id },
            },
            name: "Sprint 2 Review",
            description:
                "A mid-semester peer evaluation to assess teamwork, communication, and individual contributions during the second half of the spring term.",
            receivers: {
                connect: [alice, bob, hannah].map((u) => ({
                    id: u.id,
                })),
            },
            responders: {
                connect: [alice, bob, hannah].map((u) => ({
                    id: u.id,
                })),
            },
            startDate: daysFromToday(-1),
            dueDate: daysFromToday(6),
            feedbackForm: {
                connect: { id: feedbackForm.id },
            },
        },
        {
            project: {
                connect: { id: project262.id },
            },
            name: "Final Review",
            description:
                "A final peer evaluation to assess teamwork, communication, and individual contributions during the end of the spring term.",
            receivers: {
                connect: [alice, bob, hannah].map((u) => ({
                    id: u.id,
                })),
            },
            responders: {
                connect: [alice, bob, hannah].map((u) => ({
                    id: u.id,
                })),
            },
            startDate: daysFromToday(7),
            dueDate: daysFromToday(14),
            feedbackForm: {
                connect: { id: feedbackForm.id },
            },
        },
        {
            project: {
                connect: { id: project444.id },
            },
            name: "Sprint 1 Review",
            description:
                "A beginning-of-the-semester peer evaluation to assess teamwork, communication, and individual contributions during the first half of the spring term.",
            receivers: {
                connect: [alice, charlie, ivan].map((u) => ({
                    id: u.id,
                })),
            },
            responders: {
                connect: [alice, charlie, ivan].map((u) => ({
                    id: u.id,
                })),
            },
            startDate: daysFromToday(-9),
            dueDate: daysFromToday(-2),
            feedbackForm: {
                connect: { id: feedbackForm.id },
            },
        },
        {
            project: {
                connect: { id: project444.id },
            },
            name: "Sprint 2 Review",
            description:
                "A mid-semester peer evaluation to assess teamwork, communication, and individual contributions during the second half of the spring term.",
            receivers: {
                connect: [alice, charlie, ivan].map((u) => ({
                    id: u.id,
                })),
            },
            responders: {
                connect: [alice, charlie, ivan].map((u) => ({
                    id: u.id,
                })),
            },
            startDate: daysFromToday(-1),
            dueDate: daysFromToday(6),
            feedbackForm: {
                connect: { id: feedbackForm.id },
            },
        },
        {
            project: {
                connect: { id: project444.id },
            },
            name: "Final Review",
            description:
                "A final peer evaluation to assess teamwork, communication, and individual contributions during the end of the spring term.",
            receivers: {
                connect: [alice, charlie, ivan].map((u) => ({
                    id: u.id,
                })),
            },
            responders: {
                connect: [alice, charlie, ivan].map((u) => ({
                    id: u.id,
                })),
            },
            startDate: daysFromToday(7),
            dueDate: daysFromToday(14),
            feedbackForm: {
                connect: { id: feedbackForm.id },
            },
        },
    ];

    const assessments = await Promise.all(
        assessmentData.map((a) => prisma.assessment.create({ data: a }))
    );

    // Adds one more super simple form
    await prisma.feedbackForm.create({
        data: {
            name: "Super Simple Form",
            inquiries: {
                create: {
                    index: 0,
                    inquiry: {
                        create: {
                            type: InquiryType.FREE_RESPONSE,
                            question: "What'd you think?",
                        },
                    },
                },
            },
        },
    });

    // ----------------------------------------------------
    // Lets add two assessment responses too
    // ----------------------------------------------------
    const s1review = await prisma.assessment.findFirst({
        where: {
            project: {
                id: project262.id,
            },
            name: "Sprint 1 Review",
        },
    });

    // First create form responses
    const bobFormRes = await prisma.formResponse.create({
        data: {
            assessment: {
                connect: { id: s1review!.id },
            },
            responder: {
                connect: { id: alice.id },
            },
            respondee: {
                connect: { id: bob.id },
            },
        },
    });

    const hannahFormRes = await prisma.formResponse.create({
        data: {
            assessment: {
                connect: { id: s1review!.id },
            },
            responder: {
                connect: { id: alice.id },
            },
            respondee: {
                connect: { id: hannah.id },
            },
        },
    });

    // Then create + attach the inquiry responses
    const bobAns: Record<string, string> = {
        [inquiries[0].id]: "Bob, you're bob-ish",
        [inquiries[1].id]: "2",
        [inquiries[2].id]: "[3,3]",
    };

    await Promise.all(
        Object.entries(bobAns).map(([inqId, answer]) =>
            prisma.inquiryResponse.create({
                data: {
                    formResponse: {
                        connect: { id: bobFormRes.id },
                    },
                    Inquiry: {
                        connect: { id: inqId },
                    },
                    answer,
                },
            })
        )
    );

    const hannahAns: Record<string, string> = {
        [inquiries[0].id]: "Hannah the bobana",
        [inquiries[1].id]: "1",
        [inquiries[2].id]: "[1,1]",
    };

    await Promise.all(
        Object.entries(hannahAns).map(([inqId, answer]) =>
            prisma.inquiryResponse.create({
                data: {
                    formResponse: {
                        connect: { id: hannahFormRes.id },
                    },
                    Inquiry: {
                        connect: { id: inqId },
                    },
                    answer,
                },
            })
        )
    );
}

main()
    .then(() => {
        console.log("🌱  Database seeded");
        return prisma.$disconnect();
    })
    .catch((e) => {
        console.error(e);
        prisma.$disconnect();
        process.exit(1);
    });
