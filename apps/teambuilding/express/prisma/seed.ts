

import { PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.$transaction(async (tx) => {
    // Create or update users using their unique usernames.
    const userData: {
      username: string;
      firstName?: string;
      lastName?: string;
      email?: string;
      role: Role;
    }[] = [
      {
        username: "admin1",
        firstName: "John",
        lastName: "Admin",
        email: "john.admin@example.com",
        role: Role.ADMIN,
      },
      {
        username: "admin2",
        firstName: "Jane",
        lastName: "Admin",
        email: "jane.admin@example.com",
        role: Role.ADMIN,
      },
      {
        username: "manager1",
        firstName: "Alice",
        lastName: "Manager",
        email: "alice.manager@example.com",
        role: Role.MANAGER,
      },
      {
        username: "manager2",
        firstName: "Bob",
        lastName: "Manager",
        email: "bob.manager@example.com",
        role: Role.MANAGER,
      },
      {
        username: "manager3",
        firstName: "Carol",
        lastName: "Manager",
        email: "carol.manager@example.com",
        role: Role.MANAGER,
      },
      {
        username: "student1",
        firstName: "David",
        lastName: "Smith",
        email: "david.smith@example.com",
        role: Role.USER,
      },
      {
        username: "student2",
        firstName: "Emily",
        lastName: "Johnson",
        email: "emily.johnson@example.com",
        role: Role.USER,
      },
      {
        username: "student3",
        firstName: "Michael",
        lastName: "Brown",
        email: "michael.brown@example.com",
        role: Role.USER,
      },
      {
        username: "student4",
        firstName: "Sarah",
        lastName: "Davis",
        email: "sarah.davis@example.com",
        role: Role.USER,
      },
      {
        username: "student5",
        firstName: "James",
        lastName: "Wilson",
        role: Role.USER,
      },
      {
        username: "student6",
        firstName: "Lisa",
        lastName: "Moore",
        email: "lisa.moore@example.com",
        role: Role.USER,
      },
      {
        username: "student7",
        firstName: "Robert",
        email: "robert.taylor@example.com",
        role: Role.USER,
      },
      {
        username: "student8",
        firstName: "Jessica",
        lastName: "Anderson",
        email: "jessica.anderson@example.com",
        role: Role.USER,
      },
      {
        username: "student9",
        lastName: "Thomas",
        email: "christopher.thomas@example.com",
        role: Role.USER,
      },
      {
        username: "student10",
        role: Role.USER,
      },
    ];

    const users = await Promise.all(
      userData.map((user) =>
        tx.user.upsert({
          where: { username: user.username },
          update: {
            ...user,
          },
          create: {
            ...user,
          },
        })
      )
    );

    // Get users by username for easier relationship setup.
    const getUser = (username: string) => {
      const user = users.find((u) => u.username === username);

      if (!user) {
        throw new Error(`Could not find user: ${username}`);
      }

      return user;
    };

    const manager1 = getUser("manager1");
    const manager2 = getUser("manager2");

    // Find or create communities.
    // Community.name is not unique, so upsert() cannot be used here.
    const existingCommunity1 = await tx.community.findFirst({
      where: { name: "Software Engineering Course" },
    });

    const community1 = existingCommunity1
      ? await tx.community.update({
          where: { id: existingCommunity1.id },
          data: { managerId: manager1.id },
        })
      : await tx.community.create({
          data: {
            name: "Software Engineering Course",
            managerId: manager1.id,
          },
        });

    const existingCommunity2 = await tx.community.findFirst({
      where: { name: "Data Science Course" },
    });

    const community2 = existingCommunity2
      ? await tx.community.update({
          where: { id: existingCommunity2.id },
          data: { managerId: manager2.id },
        })
      : await tx.community.create({
          data: {
            name: "Data Science Course",
            managerId: manager2.id,
          },
        });

    // Add students to their respective communities.
    await tx.community.update({
      where: { id: community1.id },
      data: {
        users: {
          set: [
            "student1",
            "student2",
            "student3",
            "student4",
            "student5",
            "student6",
          ].map((username) => ({ id: getUser(username).id })),
        },
      },
    });

    await tx.community.update({
      where: { id: community2.id },
      data: {
        users: {
          set: [
            "student7",
            "student8",
            "student9",
            "student10",
          ].map((username) => ({ id: getUser(username).id })),
        },
      },
    });

    // Find or create teams within the Software Engineering community.
    const existingTeamAlpha = await tx.team.findFirst({
      where: {
        name: "Team Alpha",
        communityId: community1.id,
      },
    });

    const teamAlpha = existingTeamAlpha
      ? await tx.team.update({
          where: { id: existingTeamAlpha.id },
          data: { maxSize: 3 },
        })
      : await tx.team.create({
          data: {
            name: "Team Alpha",
            maxSize: 3,
            communityId: community1.id,
          },
        });

    const existingTeamBeta = await tx.team.findFirst({
      where: {
        name: "Team Beta",
        communityId: community1.id,
      },
    });

    const teamBeta = existingTeamBeta
      ? await tx.team.update({
          where: { id: existingTeamBeta.id },
          data: { maxSize: 3 },
        })
      : await tx.team.create({
          data: {
            name: "Team Beta",
            maxSize: 3,
            communityId: community1.id,
          },
        });

    // Assign students to teams.
    await tx.team.update({
      where: { id: teamAlpha.id },
      data: {
        users: {
          set: ["student1", "student2", "student3"].map(
            (username) => ({ id: getUser(username).id })
          ),
        },
      },
    });

    await tx.team.update({
      where: { id: teamBeta.id },
      data: {
        users: {
          set: ["student4", "student5", "student6"].map(
            (username) => ({ id: getUser(username).id })
          ),
        },
      },
    });
  });

  console.log("Database seeded successfully!");
}

main()
  .catch((error) => {
    console.error("Error seeding database:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
