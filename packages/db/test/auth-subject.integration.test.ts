import { afterAll, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createClient } from '../src/client.js';
import { AuthRepository } from '../src/auth/repository.js';
const client = createClient(process.env.DATABASE_URL!);
const auth = new AuthRepository(client);
afterAll(() => client.$disconnect());
it('bound subject remains identity after Google email change without rebinding another invited email', async () => {
    const subject = randomUUID();
    const email = randomUUID() + '@pelicancove.org';
    const first = await client.editorUser.create({ data: { email, authSubject: subject, status: 'active', enabled: true, role: 'editor', displayName: 'Editor' } });
    const newEmail = randomUUID() + '@pelicancove.org';
    await client.editorUser.create({ data: { email: newEmail, enabled: true, role: 'editor', displayName: 'Invited' } });
    expect((await auth.acceptIdentity({ email: newEmail, subject }, 'request')).id).toBe(first.id);
    expect((await client.editorUser.findUniqueOrThrow({ where: { email: newEmail } })).authSubject).toBeNull();
});
