export function assertNoTestAuth(env = process.env) { if (Object.entries(env).some(([key, value]) => /TEST_AUTH|AUTH_TEST/.test(key) && value && value !== '0' && value !== 'false'))
    throw new Error('Test authentication is forbidden'); }
assertNoTestAuth();
