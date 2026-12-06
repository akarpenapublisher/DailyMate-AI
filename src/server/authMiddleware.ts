import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

export interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email?: string;
    emailVerified: boolean;
    mode: 'live' | 'demo';
    idToken?: string;
  };
}

export async function verifyFirebaseBearer(token: string) {
  const projectId = firebaseConfig.projectId;
  const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });
  return {
    uid: String(payload.sub ?? payload.user_id ?? ''),
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: Boolean(payload.email_verified),
  };
}

/**
 * Authenticates requests to /api/v1/* routes.
 * - Live Mode requires a valid Firebase ID Token (`Authorization: Bearer <token>`).
 * - Demo Mode is explicitly isolated via `X-DailyMate-Mode: demo` and cannot access Firestore.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const modeHeader = req.header('X-DailyMate-Mode');
  const authHeader = req.header('Authorization');

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi kosong.' });
      return;
    }
    try {
      const verified = await verifyFirebaseBearer(token);
      if (!verified.uid) {
        res.status(401).json({ error: 'Token tidak memiliki identitas pengguna yang valid.' });
        return;
      }
      req.authUser = {
        uid: verified.uid,
        email: verified.email,
        emailVerified: verified.emailVerified,
        mode: 'live',
        idToken: token,
      };
      next();
      return;
    } catch {
      res.status(401).json({ error: 'Token Firebase tidak valid atau kedaluwarsa.' });
      return;
    }
  }

  if (modeHeader === 'demo') {
    req.authUser = {
      uid: 'demo-user-irfan',
      email: 'demo@dailymate.local',
      emailVerified: true,
      mode: 'demo',
    };
    next();
    return;
  }

  res.status(401).json({
    error: 'Autentikasi diperlukan. Silakan masuk dengan akun Google/Firebase atau aktifkan Demo Mode.',
  });
}

// Simple in-memory sliding window rate limiter
const rateBuckets = new Map<string, number[]>();

export function rateLimit(maxRequests = 60, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip ?? 'unknown'}:${req.baseUrl}`;
    const now = Date.now();
    const history = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({
        error: 'Terlalu banyak permintaan dalam waktu singkat. Coba beberapa saat lagi.',
      });
      return;
    }
    history.push(now);
    rateBuckets.set(key, history);
    next();
  };
}
