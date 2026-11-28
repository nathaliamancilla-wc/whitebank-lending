import { StaffShell } from '@/components/staff-shell';

export const dynamic = 'force-dynamic';

export default function QueuesLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell>{children}</StaffShell>;
}
