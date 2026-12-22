import { expect, it } from 'vitest';
import policies from '../src/content/policies.v1.json';
import { validatePolicies, policyParagraphs, approvedPolicyPaths } from '../src/lib/seo/policies';
it('approval requires valid version and approval date and removes draft notice', () => {
 const approved = { ...policies, status: 'approved', approvedDate: '2026-12-22' };
 expect(() => validatePolicies({ ...approved, approvedDate: null })).toThrow();
 expect(() => validatePolicies({ ...approved, version: 0 })).toThrow();
 const result = validatePolicies(approved);
 expect(policyParagraphs(result, 'privacy').join(' ')).not.toContain('Draft awaiting');
 expect(approvedPolicyPaths(result)).toEqual(['/en/privacy', '/en/cookies']);
 expect(approvedPolicyPaths(validatePolicies(policies))).toEqual([]);
});
it('keeps both policy drafts versioned and awaiting approval', () => {
 expect(policies.version).toBe(1);
 expect(policies.status).toBe('draft');
 expect(Object.keys(policies.pages)).toEqual(['privacy', 'cookies']);
 for (const policy of Object.values(policies.pages)) expect(policy.paragraphs.join(' ')).toContain('Draft awaiting Pelican Cove approval');
});
