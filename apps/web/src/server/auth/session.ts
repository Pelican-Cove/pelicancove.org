import { AuthRepository, createClient } from '@pelicancove/db';
import { authConfig } from './port';
import { cookie, GuardError } from '../admin/guards';
let client:ReturnType<typeof createClient>|undefined;
export function authDatabase(){if(!process.env.DATABASE_URL)throw new GuardError('PROVIDER_UNAVAILABLE');return client??=createClient(process.env.DATABASE_URL);}
export async function requireEditor(request:Request,capability:string){
 if(!authConfig())throw new GuardError('PROVIDER_UNAVAILABLE');
 const session=await new AuthRepository(authDatabase()).session(cookie(request,'__Host-admin-session'));
 if(!session)throw new GuardError('UNAUTHENTICATED');
 if(!session.capabilities.includes(capability))throw new GuardError('FORBIDDEN');
 return {editorId:session.editorId,capabilities:session.capabilities,requestId:crypto.randomUUID()};
}
