/**
 * The six synthetic applicants of docs/domain.md §4 (add-loan-application
 * design D3). Fixed RFC 4122 version 4 UUIDs, so the API's `@IsUUID('4')`
 * accepts them and slice 3's simulator fixtures can key on them.
 *
 * Birth dates give the §4 ages on Demo Day (1 December 2026). They hold until
 * 10 February 2027, Lito Garcia's next birthday; after that the ages drift.
 */
export interface SeedApplicant {
  id: string;
  fullName: string;
  birthDate: string;
}

export const SEED_APPLICANTS: readonly SeedApplicant[] = [
  { id: '6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f01', fullName: 'Maria Santos', birthDate: '1992-05-14' }, // 34
  { id: '6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f02', fullName: 'Joel Reyes', birthDate: '1999-08-02' }, // 27
  { id: '6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f03', fullName: 'Ramon Cruz', birthDate: '1985-03-21' }, // 41
  { id: '6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f04', fullName: 'Lito Garcia', birthDate: '1959-02-10' }, // 67
  { id: '6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f05', fullName: 'Bea Flores', birthDate: '1996-07-30' }, // 30
  { id: '6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f06', fullName: 'Nico Ramos', birthDate: '1988-04-05' }, // 38
];
