export function assertSafeRuntime(): void {
 if (process.env.NODE_ENV === 'production' && (process.env.TEST_AUTH || process.env.PROVIDER_MOCK)) throw new Error('Test modes forbidden in production');
}
