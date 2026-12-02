const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding PadhoOrion clean production database...');

  // Clean existing data
  await prisma.noteRequestResponse.deleteMany({});
  await prisma.noteRequest.deleteMany({});
  await prisma.activity.deleteMany({});
  await prisma.report.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.like.deleteMany({});
  await prisma.bookmark.deleteMany({});
  await prisma.comment.deleteMany({});
  await prisma.resource.deleteMany({});
  await prisma.announcement.deleteMany({});
  await prisma.bannedEmail.deleteMany({});
  await prisma.user.deleteMany({});

  const adminHash = bcrypt.hashSync('HALAMADRID123', 10);

  // Create Administrator account only (no dummy notes, notifications, or announcements)
  const adminUser = await prisma.user.create({
    data: {
      username: 'Adhrit',
      email: 'chopdekaradhrit2013@gmail.com',
      passwordHash: adminHash,
      grade: '8th Grade',
      role: 'ADMIN',
      isVerified: true,
      bio: 'Administrator of PadhoOrion student community.',
    },
  });

  console.log('Clean database seeded successfully with Administrator:', adminUser.email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
