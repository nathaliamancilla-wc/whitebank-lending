import { fetchApiHealth } from '@/lib/api';
import { SignInView } from './sign-in-view';

export const dynamic = 'force-dynamic';

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const [health, params] = await Promise.all([fetchApiHealth(), searchParams]);
  return <SignInView health={health} demoPassword={process.env.DEMO_PASSWORD} expired={params.expired === '1'} />;
}
