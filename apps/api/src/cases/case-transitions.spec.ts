import { CASE_STATUSES, type CaseStatus } from './case-status';
import { CASE_TRANSITIONS, isAllowedTransition } from './case-transitions';

/** docs/domain.md §9, written out edge by edge so a change to the table must change this list too. */
const EXPECTED_EDGES: [CaseStatus, CaseStatus][] = [
  ['SUBMITTED', 'AUTO_DECLINED'],
  ['SUBMITTED', 'REFERRED'],
  ['SUBMITTED', 'APPROVED'],
  ['REFERRED', 'PENDING_APPROVAL'],
  ['PENDING_APPROVAL', 'APPROVED'],
  ['PENDING_APPROVAL', 'DECLINED'],
  ['APPROVED', 'SIGNED'],
  ['APPROVED', 'OFFER_DECLINED'],
  ['SIGNED', 'PENDING_BOOKING_CHECK'],
  ['PENDING_BOOKING_CHECK', 'SIGNED'],
  ['PENDING_BOOKING_CHECK', 'BOOKED'],
  ['PENDING_BOOKING_CHECK', 'BOOKING_FAILED'],
  ['BOOKING_FAILED', 'BOOKED'],
  ['BOOKED', 'DISBURSED'],
  ['BOOKED', 'DISBURSEMENT_FAILED'],
  ['DISBURSEMENT_FAILED', 'DISBURSED'],
];

const END_STATUSES: CaseStatus[] = ['AUTO_DECLINED', 'DECLINED', 'OFFER_DECLINED', 'DISBURSED'];

describe('case transitions', () => {
  it('B7: transition table matches docs/domain.md §9', () => {
    expect(CASE_STATUSES).toHaveLength(13);
    const actual = CASE_STATUSES.flatMap((from) => CASE_TRANSITIONS[from].map((to) => `${from}->${to}`)).sort();
    const expected = EXPECTED_EDGES.map(([from, to]) => `${from}->${to}`).sort();
    expect(actual).toEqual(expected);
    expect(actual).toHaveLength(16);
    for (const end of END_STATUSES) expect(CASE_TRANSITIONS[end]).toEqual([]);
  });

  it('isAllowedTransition follows the table and refuses everything else', () => {
    const allowed = new Set(EXPECTED_EDGES.map(([from, to]) => `${from}->${to}`));
    for (const from of CASE_STATUSES) {
      for (const to of CASE_STATUSES) {
        expect(isAllowedTransition(from, to)).toBe(allowed.has(`${from}->${to}`));
      }
    }
  });
});
