import { type BookedLoan, type BookLoanRequest, ProviderUnavailableError } from '@whitebank/contracts';
import { manilaDate } from '../common/manila-date';
import { SEED_APPLICANTS } from '../database/seed/applicants';
import { applyWriteFault } from './apply-write-fault';
import { BureauSimulator } from './bureau/bureau.simulator';
import { CoreSimulator } from './core/core.simulator';
import { dueDates } from './core/due-dates';
import { DisbursementSimulator } from './disbursement/disbursement.simulator';
import { ESignatureSimulator } from './e-signature/e-signature.simulator';
import { KeyedStore } from './keyed-store';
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

describe('write faults (add-booking design D8, A-34)', () => {
  const work = () => {
    let n = 0;
    return { doWork: () => ({ simulated: true as const, n: ++n }), runs: () => n };
  };

  it('outage fails before any work and stores nothing', async () => {
    const store = new KeyedStore<{ simulated: true; n: number }>();
    const w = work();
    await expect(applyWriteFault('outage', 'core', new AbortController().signal, store, 'k', w.doWork)).rejects.toBeInstanceOf(ProviderUnavailableError);
    expect(w.runs()).toBe(0);
    expect(store.get('k')).toBeUndefined();
  });

  it('timeout does the work, then settles only when the caller aborts', async () => {
    const store = new KeyedStore<{ simulated: true; n: number }>();
    const w = work();
    const controller = new AbortController();
    let settled = false;
    const call = applyWriteFault('timeout', 'core', controller.signal, store, 'k', w.doWork).finally(() => (settled = true));
    await new Promise((r) => setTimeout(r, 20));
    expect(settled).toBe(false);
    expect(store.get('k')).toEqual({ simulated: true, n: 1 });
    controller.abort();
    await expect(call).rejects.toMatchObject({ reason: 'timeout' });
  });

  it('malformed does the work and answers with the wrong shape; none answers the stored result', async () => {
    const store = new KeyedStore<{ simulated: true; n: number }>();
    const w = work();
    const signal = new AbortController().signal;
    expect(await applyWriteFault('malformed', 'core', signal, store, 'k', w.doWork)).toEqual({ simulated: true, unexpected: 'shape' });
    expect(await applyWriteFault('none', 'core', signal, store, 'k', w.doWork)).toEqual({ simulated: true, n: 1 });
    expect(w.runs()).toBe(1);
    expect(store.count()).toBe(1);
  });
});

describe('booking simulators (add-booking design D7, D8)', () => {
  let faults: SimulatorFaultsService;
  let core: CoreSimulator;
  let disbursement: DisbursementSimulator;
  let esign: ESignatureSimulator;
  const signal = () => new AbortController().signal;
  const bookReq = (over: Partial<BookLoanRequest> = {}): BookLoanRequest => ({
    idempotencyKey: 'book-case-1',
    caseId: 'case-1',
    coreProductCode: 'CORE-PL-01',
    principalCentavos: 12_000_000,
    tenorMonths: 36,
    monthlyRateBp: 160,
    ...over,
  });
  const sums = (b: BookedLoan) => ({
    principal: b.schedule.reduce((a, r) => a + r.principalCentavos, 0),
    interest: b.schedule.reduce((a, r) => a + r.interestCentavos, 0),
    total: b.schedule.reduce((a, r) => a + r.totalCentavos, 0),
  });

  beforeEach(() => {
    faults = new SimulatorFaultsService();
    core = new CoreSimulator(faults);
    disbursement = new DisbursementSimulator(faults);
    esign = new ESignatureSimulator(faults);
  });

  it("B3: Joel's counter-offer schedule matches docs/domain.md", async () => {
    const booked = await core.bookLoan(bookReq(), signal());
    expect(booked.simulated).toBe(true);
    expect(booked.accountNumber).toMatch(/^SIM-PL-[0-9A-F]{10}$/);
    expect(booked.bookingDate).toBe(manilaDate(new Date()));
    expect(booked.interestCentavos).toBe(6_912_000);
    expect(booked.totalCentavos).toBe(18_912_000);
    expect(booked.schedule).toHaveLength(36);
    for (const r of booked.schedule.slice(0, 35)) expect(r.totalCentavos).toBe(525_333);
    expect(booked.schedule[35].totalCentavos).toBe(525_345);
    expect(booked.schedule.map((r) => r.installmentNumber)).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
    expect(booked.schedule.map((r) => r.dueDate)).toEqual(dueDates(booked.bookingDate, 36));
    expect(sums(booked)).toEqual({ principal: 12_000_000, interest: 6_912_000, total: 18_912_000 });
  });

  it('B3: interest is rounded half-up once', async () => {
    const results = [];
    for (const [i, p] of [1_000_050, 1_000_049, 1_000_051].entries()) {
      const b = await core.bookLoan(bookReq({ idempotencyKey: `book-half-${i}`, principalCentavos: p, tenorMonths: 1, monthlyRateBp: 100 }), signal());
      expect(sums(b)).toEqual({ principal: p, interest: b.interestCentavos, total: p + b.interestCentavos });
      results.push(b.interestCentavos);
    }
    expect(results).toEqual([10_001, 10_000, 10_001]);
  });

  it('B4: the same booking key returns the same account', async () => {
    const first = await core.bookLoan(bookReq(), signal());
    const again = await core.bookLoan(bookReq(), signal());
    expect(again).toEqual(first);
    expect(core.count()).toBe(1);
    expect(core.recordFor('book-case-1')).toEqual(first);
  });

  it('B4: the same disbursement key returns the same reference', async () => {
    const req = { idempotencyKey: 'disburse-case-1', caseId: 'case-1', accountNumber: 'SIM-PL-X', amountCentavos: 12_000_000 };
    const first = await disbursement.disburse(req, signal());
    expect(first).toMatchObject({ simulated: true, amountCentavos: 12_000_000 });
    expect(first.reference).toMatch(/^SIM-DSB-[0-9A-F]{10}$/);
    expect(await disbursement.disburse(req, signal())).toEqual(first);
    expect(disbursement.count()).toBe(1);
  });

  it('X2: a timed-out booking was still created', async () => {
    faults.set('core', 'timeout');
    const controller = new AbortController();
    const timedOut = core.bookLoan(bookReq(), controller.signal);
    const held = core.recordFor('book-case-1');
    expect(held).toBeDefined();
    controller.abort();
    await expect(timedOut).rejects.toMatchObject({ reason: 'timeout' });
    faults.set('core', 'none');
    expect(await core.bookLoan(bookReq(), signal())).toEqual(held);
    expect(core.count()).toBe(1);
  });

  it('X2: a booking during an outage creates nothing', async () => {
    faults.set('core', 'outage');
    await expect(core.bookLoan(bookReq(), signal())).rejects.toBeInstanceOf(ProviderUnavailableError);
    expect(core.recordFor('book-case-1')).toBeUndefined();
    expect(core.count()).toBe(0);
  });

  it('e-signature remembers its key: the same envelope for esign-<caseId>', async () => {
    const req = { idempotencyKey: 'esign-case-1', caseId: 'case-1', amountCentavos: 15_000_000, tenorMonths: 24, monthlyRateBp: 120 };
    faults.set('e-signature', 'malformed');
    expect(await esign.signOffer(req, signal())).toEqual({ simulated: true, unexpected: 'shape' });
    faults.set('e-signature', 'none');
    const signed = await esign.signOffer(req, signal());
    expect(signed.envelopeId).toMatch(/^SIM-ENV-[0-9A-F]{10}$/);
    expect(signed).toEqual(esign.recordFor('esign-case-1'));
    expect(esign.count()).toBe(1);
  });
});
