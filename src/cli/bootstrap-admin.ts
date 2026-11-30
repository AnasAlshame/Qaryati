/**
 * Creates the first ADMIN account from BOOTSTRAP_ADMIN_EMAIL and
 * BOOTSTRAP_ADMIN_PASSWORD. Operators run it once per environment:
 *
 *   npm run admin:bootstrap          (built image: node dist/cli/bootstrap-admin.js)
 *   npm run admin:bootstrap:dev      (source: tsx src/cli/bootstrap-admin.ts)
 *
 * Credentials come only from the environment, never from code or HTTP. Re-running
 * with the same email is a no-op. Afterwards, remove the password variable from
 * the environment.
 */
import { z } from 'zod';
import { connectDatabase, disconnectDatabase, sequelize } from '../config/database';
import { initializeModels } from '../models';
import { userAdminService } from '../services/user-admin.service';

const credentialsSchema = z.object({
  BOOTSTRAP_ADMIN_EMAIL: z.string().trim().toLowerCase().max(254).email(),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().min(12).max(128),
});

const main = async (): Promise<void> => {
  const parsed = credentialsSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error(
      'Set BOOTSTRAP_ADMIN_EMAIL (valid email) and BOOTSTRAP_ADMIN_PASSWORD (12-128 characters).',
    );
    process.exitCode = 1;
    return;
  }

  initializeModels(sequelize);
  await connectDatabase();
  try {
    const result = await userAdminService.bootstrapAdmin(
      parsed.data.BOOTSTRAP_ADMIN_EMAIL,
      parsed.data.BOOTSTRAP_ADMIN_PASSWORD,
    );
    console.log(
      result.created
        ? `Created ADMIN account ${result.id}.`
        : `ADMIN account already exists (${result.id}); nothing changed.`,
    );
  } catch (error) {
    console.error(`Admin bootstrap failed: ${(error as Error).message}`);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
};

void main();
