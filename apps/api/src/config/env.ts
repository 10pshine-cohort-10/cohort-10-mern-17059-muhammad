import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config({ path: new URL('../../.env', import.meta.url), quiet: true });

const JWT_SECRET_PLACEHOLDER = 'replace-with-a-random-secret-at-least-32-characters';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  DATABASE_URL: z
    .string()
    .trim()
    .min(1)
    .refine((value) => /^postgres(ql)?:\/\//.test(value), {
      message: 'Must be a PostgreSQL connection URL.',
    }),
  FRONTEND_ORIGIN: z
    .string({ error: 'FRONTEND_ORIGIN is required.' })
    .trim()
    .transform((value) => value.replace(/\/+$/, ''))
    .refine(
      (value) => {
        if (value.length === 0 || value === '*') {
          return false;
        }

        try {
          const url = new URL(value);

          return (
            (url.protocol === 'http:' || url.protocol === 'https:') &&
            url.origin === value &&
            url.username === '' &&
            url.password === ''
          );
        } catch {
          return false;
        }
      },
      {
        message:
          'FRONTEND_ORIGIN must be an exact http(s) origin without a path or wildcard.',
      },
    ),
  JWT_SECRET: z
    .string({ error: 'JWT_SECRET is required.' })
    .refine((value) => Buffer.byteLength(value, 'utf8') >= 32, {
      message: 'JWT_SECRET must be at least 32 bytes.',
    })
    .refine((value) => value !== JWT_SECRET_PLACEHOLDER, {
      message: 'JWT_SECRET must not use the example placeholder.',
    }),
  JWT_ISSUER: z.string({ error: 'JWT_ISSUER is required.' }).trim().min(1).max(256),
  JWT_AUDIENCE: z.string({ error: 'JWT_AUDIENCE is required.' }).trim().min(1).max(256),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce
    .number({ error: 'ACCESS_TOKEN_TTL_SECONDS must be a number.' })
    .int('ACCESS_TOKEN_TTL_SECONDS must be an integer.')
    .min(60, 'ACCESS_TOKEN_TTL_SECONDS must be at least 60.')
    .max(3_600, 'ACCESS_TOKEN_TTL_SECONDS must be at most 3600.')
    .default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce
    .number({ error: 'REFRESH_TOKEN_TTL_DAYS must be a number.' })
    .int('REFRESH_TOKEN_TTL_DAYS must be an integer.')
    .min(1, 'REFRESH_TOKEN_TTL_DAYS must be at least 1.')
    .max(90, 'REFRESH_TOKEN_TTL_DAYS must be at most 90.')
    .default(7),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'environment'}: ${issue.message}`)
      .join('; ');

    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  return Object.freeze(result.data);
}

export const env = loadEnv();
