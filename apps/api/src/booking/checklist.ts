/** The pre-booking checklist items (docs/domain.md §8, A-37). */
export const CHECKLIST_KEYS = ['decisionComplete', 'offerAccepted', 'documentsSigned'] as const;
export type ChecklistKey = (typeof CHECKLIST_KEYS)[number];

export const CHECKLIST_LABELS: Record<ChecklistKey, string> = {
  decisionComplete: 'Decision or approval complete',
  offerAccepted: 'Offer accepted',
  documentsSigned: 'Documents signed',
};

export interface ChecklistItem {
  key: ChecklistKey;
  label: string;
  passed: boolean;
}
