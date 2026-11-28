import { ProviderUnavailableError } from '@whitebank/contracts';
import { SEED_APPLICANTS } from '../database/seed/applicants';
import { BureauSimulator } from './bureau/bureau.simulator';
import { CoreSimulator } from './core/core.simulator';
import { KycAmlSimulator } from './kyc-aml/kyc-aml.simulator';
import { SimulatorFaultsService } from './simulator-faults.service';

const id = (name: string) => SEED_APPLICANTS.find((a) => a.fullName === name)!.id;
const UNKNOWN_ID = '9b2d7c1e-3f4a-4b5c-8d6e-7f8091a2b3c4';

describe('simulators', () => {
  let faults: SimulatorFaultsService;
  let bureau: BureauSimulator;
  let aml: KycAmlSimulator;
  let core: CoreSimulator;
  const signal = () => new AbortController().signal;

  beforeEach(() => {
    faults = new SimulatorFaultsService();
    bureau = new BureauSimulator(faults);
    aml = new KycAmlSimulator(faults);
    core = new CoreSimulator(faults);
  });

  it('answer the seeded values of docs/domain.md section 4, marked simulated', async () => {
    expect(await bureau.getReport(id('Maria Santos'), signal())).toEqual({ simulated: true, fileDepth: 'FULL', monthlyObligationsCentavos: 500_000, existingDefault: false, recentMissedPayment: false });
    expect(await bureau.getReport(id('Joel Reyes'), signal())).toEqual({ simulated: true, fileDepth: 'THIN', monthlyObligationsCentavos: 350_000, existingDefault: false, recentMissedPayment: false });
    expect(await aml.screen(id('Ramon Cruz'), signal())).toEqual({ simulated: true, sanctionsMatch: true });
    expect(await aml.screen(id('Maria Santos'), signal())).toEqual({ simulated: true, sanctionsMatch: false });
    expect(await core.getRelationship(id('Joel Reyes'), signal())).toEqual({ simulated: true, yearsAsCustomer: 2, stableSalaryInflow: false });
    expect(await core.getRelationship(id('Maria Santos'), signal())).toEqual({ simulated: true, yearsAsCustomer: 6, stableSalaryInflow: true });
  });

  it('answer an unknown applicant with no file, no match and no relationship', async () => {
    expect(await bureau.getReport(UNKNOWN_ID, signal())).toEqual({ simulated: true, fileDepth: 'NONE', monthlyObligationsCentavos: 0, existingDefault: false, recentMissedPayment: false });
    expect(await aml.screen(UNKNOWN_ID, signal())).toEqual({ simulated: true, sanctionsMatch: false });
    expect(await core.getRelationship(UNKNOWN_ID, signal())).toEqual({ simulated: true, yearsAsCustomer: 0, stableSalaryInflow: false });
  });

  it('outage throws ProviderUnavailableError at once', async () => {
    faults.set('bureau', 'outage');
    await expect(bureau.getReport(id('Maria Santos'), signal())).rejects.toEqual(new ProviderUnavailableError('bureau', 'outage'));
    // Other simulators are unaffected.
    await expect(aml.screen(id('Maria Santos'), signal())).resolves.toMatchObject({ sanctionsMatch: false });
  });

  it('timeout settles only when the caller aborts', async () => {
    faults.set('core', 'timeout');
    const controller = new AbortController();
    let settled = false;
    const pending = core.getRelationship(id('Maria Santos'), controller.signal).finally(() => (settled = true));
    await new Promise((r) => setTimeout(r, 50));
    expect(settled).toBe(false);
    controller.abort();
    await expect(pending).rejects.toEqual(new ProviderUnavailableError('core', 'timeout'));
  });

  it('malformed returns the wrong shape', async () => {
    faults.set('kyc-aml', 'malformed');
    expect(await aml.screen(id('Ramon Cruz'), signal())).toEqual({ simulated: true, unexpected: 'shape' });
  });
});
