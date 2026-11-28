import { decide, type DecisionInputs, type DecisionResult } from './engine';

/** What a stored decision record must hold to be replayed (ADR-004 R3, R5). */
export interface ReplayableRecord {
  inputs: DecisionInputs;
  rulesetVersion: string;
  scorecardVersion: string;
}

/** Re-runs a stored decision's inputs through its stored versions. The result must equal the stored one (D8). */
export function replay(record: ReplayableRecord): DecisionResult {
  return decide(record.inputs, { ruleset: record.rulesetVersion, scorecard: record.scorecardVersion });
}
