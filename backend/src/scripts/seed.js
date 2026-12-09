require('dotenv').config();
const connectDB = require('../config/db');
const { seedDemoData } = require('./seedData');

async function seed() {
  try {
    await connectDB();
    console.log('Connected to MongoDB for seeding...');
    const result = await seedDemoData();
    console.log(
      `Seeded ${result.peopleCount} people and ${result.transactionCount} transactions for demo@khataledger.com / demo1234.`
    );
    process.exit(0);
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
}

seed();
