import { authRoute } from '../../../../../server/auth/routes';
export const runtime = 'nodejs';
export const POST = (request: Request) => authRoute('signout', request);
