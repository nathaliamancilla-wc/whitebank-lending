import { StaffShell } from '@/components/staff-shell';

export const dynamic = 'force-dynamic';

export default function SimulatorsLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell>{children}</StaffShell>;
}
