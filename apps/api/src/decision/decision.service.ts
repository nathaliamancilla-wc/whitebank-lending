import { Injectable } from '@nestjs/common';
import { decide, type DecisionInputs, type DecisionResult, type DecisionVersions } from './engine';
import { ProviderGateway } from './provider-gateway';
import { RULESET_V1 } from './ruleset-v1';
import { SCORECARD_V1 } from './scorecard-v1';

/** The versions new decisions use (ADR-004 R2). Old versions stay registered for replay. */
export const CURRENT_VERSIONS: DecisionVersions = { ruleset: RULESET_V1.version, scorecard: SCORECARD_V1.version };

export interface Evaluation {
  inputs: DecisionInputs;
  versions: DecisionVersions;
  result: DecisionResult;
}

/**
 * Gathers provider data and runs the engine (add-credit-decision design D6).
 * Writes nothing: CaseDecisionService stores the result with the case's status
 * change, so this module never depends on the cases module.
 */
@Injectable()
export class DecisionService {
  constructor(private readonly gateway: ProviderGateway) {}

  async evaluate(applicantId: string, application: DecisionInputs['application']): Promise<Evaluation> {
    const providers = await this.gateway.gather(applicantId);
    const inputs: DecisionInputs = { application, ...providers };
    return { inputs, versions: CURRENT_VERSIONS, result: decide(inputs, CURRENT_VERSIONS) };
  }
}
