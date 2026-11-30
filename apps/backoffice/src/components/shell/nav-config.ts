import { FilePlus, Files, Gavel, Inbox, Landmark, type LucideIcon, ScrollText, SlidersHorizontal } from 'lucide-react';
import type { LandingQueue, StaffRole } from '@/lib/session';

/**
 * The console menu per role (staff-console spec, "Navigation shows only the
 * signed-in role's work"). Hiding an item is a convenience: the API refuses
 * other roles' routes anyway (ADR-002 R8).
 */
export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** The role's own queue: shows its count. */
  queue?: LandingQueue;
  /** Stands in for a queue in breadcrumbs and the current mark on case pages, for a role with no queue. */
  home?: true;
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV: Record<StaffRole, NavGroup[]> = {
  LOAN_OFFICER: [
    { label: 'My work', items: [{ href: '/queues/referrals', label: 'Referrals', icon: Inbox, queue: 'referrals' }] },
    {
      label: 'Applications',
      items: [
        { href: '/cases', label: 'My applications', icon: Files },
        { href: '/cases/new', label: 'New application', icon: FilePlus },
      ],
    },
  ],
  APPROVER: [{ label: 'My work', items: [{ href: '/queues/approvals', label: 'Approvals', icon: Gavel, queue: 'approvals' }] }],
  LOAN_OPERATIONS: [{ label: 'Closing & booking', items: [{ href: '/queues/bookings', label: 'Bookings', icon: Landmark, queue: 'bookings' }] }],
  // The testing account only (A-65, A-68): it lands on Simulator controls (landingPathFor); All cases is its "home" for case pages.
  TEST_ADMIN: [
    {
      label: 'Testing',
      items: [
        { href: '/simulators', label: 'Simulator controls', icon: SlidersHorizontal },
        { href: '/audit-log', label: 'Audit log', icon: ScrollText },
        { href: '/cases', label: 'All cases', icon: Files, home: true },
      ],
    },
  ],
};

/** The menu group and item of a role's own queue (or, for a role with none, its `home` item), for breadcrumbs. */
export function homeOf(role: StaffRole): { group: string; item: NavItem } {
  for (const group of NAV[role]) for (const item of group.items) if (item.queue || item.home) return { group: group.label, item };
  throw new Error(`No queue in the menu for ${role}.`);
}

/** Where a path sits in the menu: its group and item, or null. */
export function navEntryFor(role: StaffRole, path: string): { group: string; item: NavItem } | null {
  for (const group of NAV[role]) for (const item of group.items) if (item.href === path) return { group: group.label, item };
  return null;
}

/**
 * The menu item to mark current for a path: the exact item, or for a case
 * page (`/cases/<id>`) the role's own queue, where cases are worked from.
 */
export function currentHref(role: StaffRole, path: string): string | null {
  if (navEntryFor(role, path)) return path;
  if (/^\/cases\/[^/]+$/.test(path) && path !== '/cases/new') return homeOf(role).item.href;
  return null;
}

/** Breadcrumbs back to the role's queue: "My work / Referrals", plus the current page if given. */
export function queueTrail(role: StaffRole, current?: string): { label: string; href?: string }[] {
  const home = homeOf(role);
  const trail = [{ label: home.group }, { label: home.item.label, href: home.item.href }];
  return current ? [...trail, { label: current }] : trail;
}

/** Breadcrumbs for a page in the menu: "Applications / My applications". */
export function pageTrail(role: StaffRole, path: string, fallback: { group: string; label: string }): { label: string; href?: string }[] {
  const entry = navEntryFor(role, path);
  return entry ? [{ label: entry.group }, { label: entry.item.label, href: entry.item.href }] : [{ label: fallback.group }, { label: fallback.label }];
}
