/**
 * Runs a local MongoDB on port 27018 for development without Atlas.
 * Data persists in ./.local-db. Stop with Ctrl+C.
 *
 *   npm run db:local
 *   MONGODB_URI=mongodb://127.0.0.1:27018/portfolio
 */
import { mkdirSync } from "node:fs";
import { MongoMemoryServer } from "mongodb-memory-server";

const dbPath = new URL("../.local-db", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
mkdirSync(dbPath, { recursive: true });

const server = await MongoMemoryServer.create({
  instance: { port: Number(process.env.LOCAL_DB_PORT) || 27018, ip: "127.0.0.1", dbPath, storageEngine: "wiredTiger" },
});
console.log(`Local MongoDB running at ${server.getUri()}  (data: ${dbPath})`);

const stop = async () => {
  await server.stop({ doCleanup: false });
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
