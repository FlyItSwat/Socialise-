import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-security.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

import { isAdminEmail } from '../utils/business.ts';
import { validateEmail } from '../utils/validation.ts';

export type DbUser = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  dbUser?: DbUser;
}

async function upsertFirebaseUser(uid: string, email: string, name?: string, picture?: string): Promise<DbUser | null> {
  const cleanEmail = email.toLowerCase().trim();
  if (!validateEmail(cleanEmail)) {
    return null;
  }
  const baseUsername = cleanEmail
    .split('@')[0]
    .replace(/[^a-z0-9_]/gi, '_')
    .toLowerCase()
    .slice(0, 18);
  const fallbackUsername = `${baseUsername || 'student'}_${uid.slice(-4).toLowerCase()}`;

  const existingByUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existingByUid.length > 0) {
    return existingByUid[0];
  }

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: cleanEmail,
      name: name?.trim() || cleanEmail.split('@')[0],
      username: fallbackUsername,
      avatarUrl: picture || null,
      onboardingCompleted: false,
      isDemo: false,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: cleanEmail,
      },
    })
    .returning();

  return inserted[0];
}

export async function resolveUserFromBearerToken(token: string): Promise<DbUser | null> {
  if (!token) return null;

  // 1. Check SOCIALISE signed session token (email/password & demo accounts)
  if (token.startsWith('soc_')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    const found = await db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
    if (found.length === 0 || found[0].uid !== payload.uid) return null;
    return found[0];
  }

  // 2. Check Firebase ID Token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) return null;
    return await upsertFirebaseUser(
      decoded.uid,
      decoded.email,
      decoded.name,
      decoded.picture
    );
  } catch {
    return null;
  }
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const resolved = await resolveUserFromBearerToken(token);
    if (!resolved) {
      return res.status(401).json({ error: 'Session expired or invalid' });
    }
    req.dbUser = resolved;
    return next();
  } catch (error) {
    console.error('Auth lookup error:', error);
    return res.status(500).json({ error: 'Authentication verification failed' });
  }
};
