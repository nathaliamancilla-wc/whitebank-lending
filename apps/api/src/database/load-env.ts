import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Loads `.env` files for scripts that run outside Nest (migrations, seed).
 * Variables already set in the environment (CI, shell) always win.
 */
export function loadEnvFiles(): void {
  for (const file of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
}
