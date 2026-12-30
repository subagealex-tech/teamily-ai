import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { prisma } from './prisma';
import bcrypt from 'bcryptjs';

const JWT_SECRET = new TextEncoder().encode(
  process.env.NEXTAUTH_SECRET || 'your-secret-key-change-in-production'
);

const JWT_EXPIRY = '7d';

export interface TokenPayload {
  userId: string;
  email: string;
  name?: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createToken(payload: TokenPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(JWT_EXPIRY)
    .sign(JWT_SECRET);
}

export async function verifyToken(token: string): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as TokenPayload;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<TokenPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('auth-token')?.value;
  if (!token) return null;
  return verifyToken(token);
}

export async function setAuthCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set('auth-token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  });
}

export async function clearAuthCookie() {
  const cookieStore = await cookies();
  cookieStore.delete('auth-token');
}

export async function getCurrentUser() {
  // Support both the custom JWT cookie and NextAuth sessions (used by /auth/signin).
  let userId: string | undefined;
  let email: string | undefined;

  const session = await getSession();
  if (session) {
    userId = session.userId;
    email = session.email;
  } else {
    try {
      const { auth } = await import('./auth/nextauth');
      const nextAuthSession = await auth();
      userId = (nextAuthSession?.user as any)?.id;
      email = nextAuthSession?.user?.email || undefined;
    } catch {
      // NextAuth session unavailable
    }
  }

  if (!userId && !email) {
    // Fall back to a default demo user so the app works without logging in.
    let demoUser = await prisma.user.findUnique({ where: { email: 'demo@teamily.local' } });
    if (!demoUser) {
      try {
        demoUser = await prisma.user.create({
          data: {
            email: 'demo@teamily.local',
            name: 'Demo User',
            passwordHash: '',
            preferences: { create: {} },
          },
        });
      } catch {
        demoUser = await prisma.user.findUnique({ where: { email: 'demo@teamily.local' } });
      }
    }
    if (demoUser) {
      return {
        id: demoUser.id,
        email: demoUser.email,
        name: demoUser.name,
        avatar: demoUser.avatar,
        preferences: undefined,
        createdAt: demoUser.createdAt,
      };
    }
    return null;
  }

  return prisma.user.findFirst({
    where: userId ? { id: userId } : { email: email! },
    select: {
      id: true,
      email: true,
      name: true,
      avatar: true,
      preferences: true,
      createdAt: true,
    },
  });
}

export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('Unauthorized');
  }
  return user;
}

export async function createUser(data: {
  email: string;
  password: string;
  name?: string;
}) {
  const existingUser = await prisma.user.findUnique({
    where: { email: data.email },
  });

  if (existingUser) {
    throw new Error('User already exists');
  }

  const passwordHash = await hashPassword(data.password);

  const user = await prisma.user.create({
    data: {
      email: data.email,
      name: data.name,
      passwordHash,
      preferences: {
        create: {},
      },
    },
  });

  return user;
}

export async function authenticateUser(email: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user || !user.passwordHash) {
    return null;
  }

  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
    return null;
  }

  return user;
}