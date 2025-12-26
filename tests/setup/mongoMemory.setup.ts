import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

// Start an in-memory MongoDB instance immediately when this file is imported.
// This file is intended to be listed in Jest's `setupFiles` so it runs before
// test modules and the application code are imported.

(async () => {
  try {
    const mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();

    // Expose the server instance globally so other setup files can stop it.
    (global as any).__MONGO_MEMORY_SERVER__ = mongoServer;

    await mongoose.connect(mongoUri);

    // Expose the uri for debugging if needed
    (global as any).__MONGO_MEMORY_URI__ = mongoUri;
    // Log only when DEBUG is enabled
    if (process.env.DEBUG) {
      // eslint-disable-next-line no-console
      console.log('[mongoMemory.setup] Connected to in-memory MongoDB:', mongoUri);
    }

    // Ensure graceful shutdown if the process exits
    const cleanup = async () => {
      try {
        await mongoose.disconnect();
      } catch (e) {
        // ignore
      }

      try {
        const srv: MongoMemoryServer | undefined = (global as any).__MONGO_MEMORY_SERVER__;
        if (srv) await srv.stop();
      } catch (e) {
        // ignore
      }
    };

    process.on('exit', cleanup);
    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('[mongoMemory.setup] Failed to start in-memory MongoDB', error);
    // Fail fast in test environment
    process.exit(1);
  }
})();
