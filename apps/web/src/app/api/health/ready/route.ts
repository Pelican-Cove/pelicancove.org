import { authDatabase } from '../../../../server/auth/session';
export const runtime = 'nodejs';
export async function GET() { try {
    await authDatabase().$queryRaw `SELECT 1`;
    return Response.json({ status: 'ok' }, { headers: { 'cache-control': 'no-store' } });
}
catch {
    return Response.json({ status: 'unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } });
} }
