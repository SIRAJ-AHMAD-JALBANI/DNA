require('dotenv').config();
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const categories = [
  ['DNA Storage Basics', 'dna-storage-basics', 'Clear introductions to the ideas behind biological data storage.'],
  ['Encoding and Decoding', 'encoding-decoding', 'How digital information is translated into DNA and recovered again.'],
  ['Synthesis and Sequencing', 'synthesis-sequencing', 'The laboratory processes that write and read molecular data.'],
  ['Error Correction', 'error-correction', 'Methods for keeping stored information accurate over time.'],
  ['Archival Storage', 'archival-storage', 'Long-term preservation, durability, scale, and real-world use cases.'],
];

async function seedContent() {
  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
  const admin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!admin || admin.role !== 'ADMIN') throw new Error('Create the admin account before seeding content.');

  for (const [name, slug, description] of categories) {
    await prisma.category.upsert({ where: { slug }, update: { name, description }, create: { name, slug, description } });
  }

  const category = await prisma.category.findUnique({ where: { slug: 'dna-storage-basics' } });
  const article = await prisma.article.upsert({
    where: { slug: 'what-is-dna-data-storage' },
    update: {},
    create: {
      title: 'What Is DNA Data Storage?',
      slug: 'what-is-dna-data-storage',
      excerpt: 'A clear introduction to the idea of using DNA molecules as a medium for long-term digital information.',
      content: '<p>DNA data storage is an approach to preserving digital information in the sequence of bases that make up a DNA molecule.</p><h2>Why DNA?</h2><p>DNA is extraordinarily dense and can remain readable for long periods when it is stored in suitable conditions. That makes it interesting for archives that do not need to be accessed every second.</p><h2>How the idea works</h2><p>Digital files are converted into sequences made from the DNA bases A, C, G, and T. Synthetic biology techniques write those sequences, while sequencing instruments read them back and software reconstructs the original data.</p><blockquote>DNA storage is best understood as a possible archival layer alongside existing disks, tape, and cloud systems.</blockquote><h2>What remains difficult</h2><p>Writing and reading DNA is still slower and more expensive than everyday storage. Researchers are working on synthesis cost, sequencing speed, random access, and robust error correction.</p>',
      status: 'PUBLISHED',
      authorId: admin.id,
      categoryId: category.id,
      publishedAt: new Date(),
      seoTitle: 'What Is DNA Data Storage? | DNA as Data Storage',
      seoDescription: 'An accessible introduction to DNA data storage, how it works, and why it matters for long-term archives.',
    },
  });

  console.log(`Seeded ${categories.length} categories and article: ${article.slug}`);
}

seedContent()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());