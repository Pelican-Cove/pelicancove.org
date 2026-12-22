import source from '../../content/policies.v1.json';
export type Policies = { version: number; status: 'draft' | 'approved'; approvedDate: string | null; pages: typeof source.pages };
export function validatePolicies(value: unknown): Policies {
 const data = value as Policies;
 if (!data || !Number.isInteger(data.version) || data.version < 1 || !['draft', 'approved'].includes(data.status)) throw new Error('Invalid policy version or status');
 if (data.approvedDate !== null && (typeof data.approvedDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.approvedDate) || new Date(data.approvedDate).toISOString().slice(0, 10) !== data.approvedDate)) throw new Error('Invalid approval date');
 if (data.status === 'approved' && !data.approvedDate) throw new Error('Approved policies require approval date');
 for (const name of ['privacy', 'cookies'] as const) {
  const page = data.pages?.[name];
  if (!page || typeof page.title !== 'string' || !page.title.trim() || !Array.isArray(page.paragraphs) || !page.paragraphs.length || page.paragraphs.some(text => typeof text !== 'string' || !text.trim())) throw new Error('Invalid policy content');
 }
 return data;
}
export function policyParagraphs(data: Policies, name: keyof Policies['pages']): string[] {
 return data.pages[name].paragraphs.filter(text => data.status !== 'approved' || !text.startsWith('Draft awaiting Pelican Cove approval.'));
}
export function approvedPolicyPaths(data: Policies): string[] { return data.status === 'approved' ? ['/en/privacy', '/en/cookies'] : []; }
export const policies = validatePolicies(source);
