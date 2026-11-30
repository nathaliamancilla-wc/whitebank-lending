import { describe, expect, it } from 'vitest';
import { auditApiQuery, auditFiltersFrom, auditPageHref } from './audit-log';

describe('audit log filters (add-audit-log-and-alerts D4)', () => {
  it('reads the first value of a repeated parameter, trims, and leaves absent ones empty', () => {
    expect(auditFiltersFrom({ case: [' PL-000005 ', 'PL-000006'], actor: 'rina.aquino', action: undefined })).toEqual({
      case: 'PL-000005',
      actor: 'rina.aquino',
      action: '',
      before: '',
    });
  });

  it('builds an encoded API query without empty filters', () => {
    expect(auditApiQuery({ case: '', actor: '', action: '', before: '' })).toBe('');
    expect(auditApiQuery({ case: 'PL-000005', actor: 'rina.aquino', action: 'REFERRAL_APPROVED', before: '42' })).toBe(
      '?caseReference=PL-000005&actor=rina.aquino&action=REFERRAL_APPROVED&before=42',
    );
    expect(auditApiQuery({ case: 'PL 5&x=1', actor: '', action: '', before: '' })).toBe('?caseReference=PL+5%26x%3D1');
  });

  it('links back to the page with the filters kept', () => {
    expect(auditPageHref({ case: '', actor: 'rina.aquino', action: '', before: '42' })).toBe('/audit-log?actor=rina.aquino&before=42');
    expect(auditPageHref({ case: '', actor: '', action: '', before: '' })).toBe('/audit-log');
  });
});
