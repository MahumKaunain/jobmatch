import os from 'os';
import mongoose from 'mongoose';
import type { MongoMemoryServer } from 'mongodb-memory-server';

let memoryServer: MongoMemoryServer | undefined;

/**
 * Gives each test file a clean database and wipes it between tests.
 * - In CI, MONGO_TEST_URI points at a real MongoDB container (see .github/workflows/ci.yml).
 * - Locally, if MONGO_TEST_URI is not set, an in-memory MongoDB is started instead.
 */
export function useTestDb() {
  beforeAll(async () => {
    let uri = process.env.MONGO_TEST_URI;
    if (!uri) {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri();
    }
    // A separate database per test run, so runs never see each other's data.
    const dbName = `jobmatch_test_${process.pid}_${Date.now()}`;
    // The MongoDB driver loads Node's `os` module with a dynamic import(), which Jest's sandbox
    // doesn't support. Without it the handshake is sent empty and MongoDB rejects the connection
    // ("Missing required sub-document 'driver'"), so pass `os` in directly. Tests only.
    await mongoose.connect(uri, { dbName, runtimeAdapters: { os } });
    await mongoose.connection.syncIndexes();
  }, 120000);

  afterEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
    await memoryServer?.stop();
  });
}