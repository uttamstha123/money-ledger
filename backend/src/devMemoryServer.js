require('dotenv').config();
const { MongoMemoryServer } = require('mongodb-memory-server');
const connectDB = require('./config/db');
const createApp = require('./app');
const { seedDemoData } = require('./scripts/seedData');

const PORT = process.env.PORT || 5000;

async function startWithMemoryDB() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await connectDB(uri);
  console.log('Connected to local in-memory MongoDB');

  const seeded = await seedDemoData();
  console.log(
    `Auto-seeded ${seeded.peopleCount} people and ${seeded.transactionCount} transactions (demo@khataledger.com / demo1234)`
  );

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await mongod.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startWithMemoryDB().catch((err) => {
  console.error('Failed to start dev memory server:', err);
  process.exit(1);
});
