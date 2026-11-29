import { SEED_APPLICANTS } from '../database/seed/applicants';
import { BureauSimulator } from '../simulators/bureau/bureau.simulator';
import { CoreSimulator } from '../simulators/core/core.simulator';
import { KycAmlSimulator } from '../simulators/kyc-aml/kyc-aml.simulator';
import { SimulatorFaultsService } from '../simulators/simulator-faults.service';
import { ProviderGateway } from './provider-gateway';

const MARIA = SEED_APPLICANTS[0].id;

describe('ProviderGateway', () => {
  let faults: SimulatorFaultsService;
  let gateway: ProviderGateway;

  beforeEach(() => {
    faults = new SimulatorFaultsService();
    gateway = new ProviderGateway(new BureauSimulator(faults), new KycAmlSimulator(faults), new CoreSimulator(faults), 200);
  });

  it('X1: each fault mode makes the provider unavailable', async () => {
    for (const fault of ['outage', 'timeout', 'malformed'] as const) {
      faults.set('bureau', fault);
      const started = Date.now();
      const { bureau, kycAml, core } = await gateway.gather(MARIA);
      const elapsed = Date.now() - started;
      expect(bureau).toEqual({ status: 'unavailable', reason: fault });
      expect(kycAml.status).toBe('answered');
      expect(core.status).toBe('answered');
      if (fault === 'timeout') {
        expect(elapsed).toBeGreaterThanOrEqual(150);
        expect(elapsed).toBeLessThan(1000);
      } else {
        expect(elapsed).toBeLessThan(150);
      }
    }
  });

  it('a shape-valid answer is passed through as answered', async () => {
    const { bureau } = await gateway.gather(MARIA);
    expect(bureau).toEqual({
      status: 'answered',
      response: { simulated: true, fileDepth: 'FULL', monthlyObligationsCentavos: 500_000, existingDefault: false, recentMissedPayment: false },
    });
  });

  it('a reply with an extra field, a float or a negative is malformed', async () => {
    const bad = [
      { simulated: true, fileDepth: 'FULL', monthlyObligationsCentavos: 500_000, existingDefault: false, recentMissedPayment: false, extra: 1 },
      { simulated: true, fileDepth: 'FULL', monthlyObligationsCentavos: 5000.5, existingDefault: false, recentMissedPayment: false },
      { simulated: true, fileDepth: 'FULL', monthlyObligationsCentavos: -1, existingDefault: false, recentMissedPayment: false },
      { simulated: false, fileDepth: 'FULL', monthlyObligationsCentavos: 0, existingDefault: false, recentMissedPayment: false },
    ];
    for (const reply of bad) {
      const g = new ProviderGateway({ getReport: async () => reply as never }, new KycAmlSimulator(faults), new CoreSimulator(faults), 200);
      expect((await g.gather(MARIA)).bureau).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
    const throwsPlain = new ProviderGateway({ getReport: async () => { throw new Error('boom'); } }, new KycAmlSimulator(faults), new CoreSimulator(faults), 200);
    expect((await throwsPlain.gather(MARIA)).bureau).toEqual({ status: 'unavailable', reason: 'outage' });
  });

  it('X1: a provider that ignores the abort still times out', async () => {
    // A port that never settles and never looks at its signal.
    const stuck = new ProviderGateway({ getReport: () => new Promise<never>(() => undefined) }, new KycAmlSimulator(faults), new CoreSimulator(faults), 200);
    const started = Date.now();
    let fallback: NodeJS.Timeout | undefined;
    const result = await Promise.race([
      stuck.gather(MARIA).then((g) => g.bureau),
      new Promise((resolve) => {
        fallback = setTimeout(() => resolve('still waiting after 1500 ms'), 1500);
      }),
    ]);
    clearTimeout(fallback);
    expect(result).toEqual({ status: 'unavailable', reason: 'timeout' });
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
