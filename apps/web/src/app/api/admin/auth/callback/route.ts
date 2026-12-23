import { authRoute } from '../../../../../server/auth/routes';
export const runtime = 'nodejs';
export const GET = (request: Request) => authRoute('callback', request);
