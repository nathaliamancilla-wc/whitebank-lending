/** A seeded synthetic applicant as `GET /applicants` returns it. `birthDate` is `YYYY-MM-DD`. */
export interface ApplicantView {
  id: string;
  fullName: string;
  birthDate: string;
}
