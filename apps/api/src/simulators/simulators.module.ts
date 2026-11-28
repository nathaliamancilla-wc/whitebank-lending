import { Global, Module } from '@nestjs/common';
import { CORE_BANKING_PORT, CREDIT_BUREAU_PORT, DISBURSEMENT_PORT, E_SIGNATURE_PORT, KYC_AML_PORT } from '@whitebank/contracts';
import { BureauSimulator } from './bureau/bureau.simulator';
import { CoreSimulator } from './core/core.simulator';
import { DisbursementSimulator } from './disbursement/disbursement.simulator';
import { ESignatureSimulator } from './e-signature/e-signature.simulator';
import { KycAmlSimulator } from './kyc-aml/kyc-aml.simulator';
import { SimulatorFaultsService } from './simulator-faults.service';
import { SimulatorsController } from './simulators.controller';

/**
 * The only place simulator classes are bound to port tokens (ADR-005 R2, R3).
 * Swapping in a real provider means changing a binding here, nothing else.
 * Global, so decision code gets the ports by token without importing this
 * module (non-negotiable 14).
 */
@Global()
@Module({
  controllers: [SimulatorsController],
  providers: [
    SimulatorFaultsService,
    { provide: CREDIT_BUREAU_PORT, useClass: BureauSimulator },
    { provide: KYC_AML_PORT, useClass: KycAmlSimulator },
    { provide: CORE_BANKING_PORT, useClass: CoreSimulator },
    { provide: E_SIGNATURE_PORT, useClass: ESignatureSimulator },
    { provide: DISBURSEMENT_PORT, useClass: DisbursementSimulator },
  ],
  exports: [CREDIT_BUREAU_PORT, KYC_AML_PORT, CORE_BANKING_PORT, E_SIGNATURE_PORT, DISBURSEMENT_PORT],
})
export class SimulatorsModule {}
