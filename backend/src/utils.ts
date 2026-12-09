import { AwsClient } from 'aws4fetch';
import { drizzle } from 'drizzle-orm/d1';
import type { Env } from './env';

export const getDb = (env: Env) => drizzle(env.DB);

export const r2ObjectUrl = (env: Env, key: string) => `${env.CLOUDFLARE_R2_ENDPOINT}/${env.CLOUDFLARE_R2_BUCKET_NAME}/${key}`;

export const getR2 = (env: Env) =>
  new AwsClient({
    accessKeyId: env.CLOUDFLARE_R2_ACCESS_KEY_ID,
    secretAccessKey: env.CLOUDFLARE_R2_SECRET_ACCESS_KEY,
    service: 's3',
    region: 'auto',
  });

export const presignR2Put = async (env: Env, key: string, mime?: string) => {
  const request = new Request(`${r2ObjectUrl(env, key)}?X-Amz-Expires=86400`, {
    method: 'PUT',
    headers: mime ? { 'Content-Type': mime } : undefined,
  });
  const signed = await getR2(env).sign(request, {
    aws: { signQuery: true, allHeaders: true },
  });
  return signed.url;
};

// Cloudflare 官方测试 secret（Always passes）：任意 token 都判通过，只兜底本地开发，不进生产
const TURNSTILE_ALWAYS_PASS_SECRET = '1x0000000000000000000000000000000AA';

// wrangler dev 只在本机域名上服务：portless 的 *.localhost 与 api:run 的 localhost / 127.0.0.1
const isLocalRequest = (url: string) => {
  const { hostname } = new URL(url);
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]'
  );
};

export const verifyTurnstile = async (env: Env, token: string, requestUrl: string) => {
  const secret =
    env.CLOUDFLARE_TURNSTILE_DEV_SECRET_KEY ||
    (isLocalRequest(requestUrl) ? TURNSTILE_ALWAYS_PASS_SECRET : env.CLOUDFLARE_TURNSTILE_SECRET_KEY);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secret,
      response: token,
    }),
  });
  const data = (await res.json()) as { success: boolean };
  return data.success;
};
