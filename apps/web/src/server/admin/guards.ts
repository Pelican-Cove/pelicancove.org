import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
export class GuardError extends Error { constructor(public readonly code: string) { super(code); } }
export function checkOrigin(request: Request, origin: string) { if (request.headers.get('origin') !== origin) throw new GuardError('FORBIDDEN'); }
export function checkCsrf(token: string | null | undefined, expectedHash: string) { const actual=createHash('sha256').update(token ?? '').digest('hex'); if (!token || expectedHash.length!==64 || !timingSafeEqual(Buffer.from(actual),Buffer.from(expectedHash))) throw new GuardError('FORBIDDEN'); }
export const ipHash=(key:string,ip:string)=>createHmac('sha256',key).update(ip).digest('hex');
export async function readBody(request:Request, limit=4096):Promise<Record<string,unknown>> {
 const reader=request.body?.getReader(); let size=0; const chunks:Uint8Array[]=[];
 if (Number(request.headers.get('content-length'))>limit) throw new GuardError('VALIDATION');
 if(reader) { try { while(true) { const item=await reader.read();if(item.done)break;size+=item.value.byteLength;if(size>limit){await reader.cancel();throw new GuardError('VALIDATION');}chunks.push(item.value); } } finally { reader.releaseLock(); } }
 try { const value:unknown=JSON.parse(Buffer.concat(chunks).toString('utf8')); if(!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).some(key=>!['csrfToken','returnPath'].includes(key)))throw new Error(); return value as Record<string,unknown>; }catch{throw new GuardError('VALIDATION');}
}
export const adminHeaders={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-robots-tag':'noindex'};
export function safeError(error:unknown,requestId:string) {const raw=error && typeof error==='object' && 'code' in error?String(error.code):'PROVIDER_UNAVAILABLE';const statuses:Record<string,number>={VALIDATION:400,UNAUTHENTICATED:401,FORBIDDEN:403,RATE_LIMITED:429,CONFLICT:409};const code=Object.hasOwn(statuses,raw)?raw:'PROVIDER_UNAVAILABLE';return Response.json({error:{code,message:'Request could not be completed.',requestId}},{status:statuses[code]??503,headers:{...adminHeaders,'x-request-id':requestId}});}
export function cookie(request:Request,name:string) { return request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)??''; }
export function secureCookie(name:string,value:string,maxAge:number){return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;}
