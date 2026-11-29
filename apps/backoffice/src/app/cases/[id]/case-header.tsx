import { FileText } from 'lucide-react';
import { queueTrail } from '@/components/shell/nav-config';
import { Breadcrumbs } from '@/components/shell/page-header';
import { Ref } from '@/components/ui/format';
import { GradeBadge } from '@/components/ui/grade-badge';
import { Pill, StatusPill } from '@/components/ui/pill';
import { Stepper } from '@/components/ui/stepper';
import { type CaseView, SYNTHETIC_LABEL } from '@/lib/cases';
import { formatDateTime } from '@/lib/format';
import { formatPesos } from '@/lib/money';
import { pipelineFor } from '@/lib/pipeline';
import type { StaffUser } from '@/lib/session';

/**
 * The loan file's header (staff-console spec, "The case page shows where the
 * case is in the pipeline"): breadcrumbs back to the viewer's queue, the
 * applicant, reference, amount, tenor, product, status and grade, then the
 * pipeline stepper.
 */
export function CaseHeader({ loanCase: c, viewer }: { loanCase: CaseView; viewer: StaffUser }) {
  return (
    <header className="mb-5">
      <Breadcrumbs trail={queueTrail(viewer.role, c.reference)} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <span aria-hidden="true" className="hidden h-12 w-12 shrink-0 place-items-center rounded-2xl border border-ink-800/10 bg-paper text-ink-800 shadow-card sm:grid">
            <FileText size={22} />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-slate-500">
              Loan file <Ref className="ml-1 text-ink-800">{<span data-testid="case-reference">{c.reference}</span>}</Ref>
            </p>
            <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-tight text-ink-800 sm:text-[32px]">{c.applicant.fullName}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-600">
              <span className="font-display text-lg font-extrabold text-ink-800 tabular-nums">{formatPesos(c.amountCentavos)}</span>
              <span>{c.tenorMonths} months</span>
              <span>
                Personal loan {c.productCode} {c.productConfigVersion}
              </span>
              <span>
                Created by {c.createdBy.displayName}, {formatDateTime(c.createdAt)}
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.decision?.grade && <GradeBadge grade={c.decision.grade} size="lg" />}
          <StatusPill status={c.status} data-testid="case-status" />
        </div>
      </div>
      <div className="mt-3">
        <Pill tone="warn" data-testid="synthetic-label">
          {SYNTHETIC_LABEL}
        </Pill>
      </div>
      <div className="mt-5">
        <Stepper stages={pipelineFor(c.status, c.referral !== null)} />
      </div>
    </header>
  );
}
