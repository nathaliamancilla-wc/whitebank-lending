import type { StaffRole } from './session';

/**
 * "Getting started" copy for each role's home queue (staff-console spec, "The
 * role's home explains itself on first use"). Plain language, second person.
 */
/** Roles with a home queue; the testing account has none, so no card (A-68). */
export type QueueRole = Exclude<StaffRole, 'TEST_ADMIN'>;

export const GETTING_STARTED: Record<QueueRole, { title: string; intro: string; steps: string[] }> = {
  LOAN_OFFICER: {
    title: 'Getting started as a loan officer',
    intro: 'You capture applications and review the ones the automated decision could not settle.',
    steps: [
      'Start a new application from the menu. The decision runs as soon as you submit it.',
      'Cases referred for review land here. Open one to see why it was referred.',
      'Recommend approve as requested, a counter-offer or a decline. An approver makes the final call.',
    ],
  },
  APPROVER: {
    title: 'Getting started as an approver',
    intro: 'You approve or decline the loan officers’ recommendations, within your authority.',
    steps: [
      'Every case awaiting approval is listed here, oldest first.',
      'A case above your authority or outside your grades is flagged. You can still decline it.',
      'Open a case to see the score, the reasons and the officer’s rationale before you decide.',
    ],
  },
  LOAN_OPERATIONS: {
    title: 'Getting started in loan operations',
    intro: 'You book signed loans into the core and disburse them, always with a second pair of eyes.',
    steps: [
      'Ready to prepare: tick the pre-booking checklist and prepare the booking.',
      'Awaiting check: a different loan operations user approves or rejects it.',
      'Exceptions: a booking or disbursement that failed. Retrying never creates a duplicate.',
    ],
  },
};

export const GETTING_STARTED_STORAGE_KEY = (role: StaffRole) => `wb.gettingStarted.${role}.dismissed`;
