import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
/** Server-only: caller supplies runtime URL; importing never opens a connection. */
export function createClient(databaseUrl: string): PrismaClient {
 if (typeof window !== 'undefined') throw new Error('Database is server-only');
 const url = new URL(databaseUrl);
 if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('PostgreSQL URL required');
 return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 }) });
}
