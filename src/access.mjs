// Who may use the real app: only requests with a valid Cloudflare Access token (RS256 JWT) from
// the team named in ACCESS_TEAM_DOMAIN. The containers share one network namespace with the tunnel,
// so a request coming from 127.0.0.1 proves nothing by itself. ACCESS_AUD pins the Access
// application; without it, the first valid token pins its own audience in DATA_DIR/access.json.
import { createPublicKey, verify } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function accessChecker({ team, aud = '', dataDir, fetchImpl = fetch, now = () => Date.now() }) {
  const name = String(team ?? '').replace(/^https:\/\//, '').split('.')[0].trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error('ACCESS_TEAM_DOMAIN must name the Cloudflare Access team.');
  const issuer = `https://${name}.cloudflareaccess.com`;
  const pinFile = join(dataDir, 'access.json');
  let keys = new Map();
  let fetchedAt = 0;
  const pinned = () => {
    if (aud) return aud;
    try {
      return JSON.parse(readFileSync(pinFile, 'utf8')).aud ?? '';
    } catch {
      return '';
    }
  };
  async function keyFor(kid) {
    const age = now() - fetchedAt;
    if (age > 3_600_000 || (!keys.has(kid) && age > 60_000)) {
      const res = await fetchImpl(`${issuer}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(10_000) });
      const jwks = await res.json();
      keys = new Map(jwks.keys.filter((k) => k.kty === 'RSA').map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
      fetchedAt = now();
    }
    return keys.get(kid);
  }
  /** The person's email, or null when the token is missing or not valid. */
  return async function who(headers) {
    const token = String(headers['cf-access-jwt-assertion'] ?? '');
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const [head, body] = parts.slice(0, 2).map((p) => JSON.parse(Buffer.from(p, 'base64url')));
      if (head.alg !== 'RS256' || body.iss !== issuer) return null;
      const t = now() / 1000;
      if (!(body.exp > t - 30) || (body.nbf ?? 0) > t + 30) return null;
      const auds = [].concat(body.aud ?? []).filter((a) => typeof a === 'string' && a);
      const pin = pinned();
      if (!auds.length || (pin && !auds.includes(pin))) return null;
      const key = await keyFor(head.kid);
      if (!key || !verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'))) return null;
      if (!pin) writeFileSync(pinFile, JSON.stringify({ team: name, aud: auds[0], source: 'first use' }));
      return String(body.email ?? body.common_name ?? 'access');
    } catch {
      return null;
    }
  };
}
