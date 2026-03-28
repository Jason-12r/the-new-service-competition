import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const JWT_ISSUER = 'stitch-backend';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(password, salt, 120000, 32, 'sha256')
    .toString('hex');
  // Format: pbkdf2$sha256$120000$<salt>$<hash>
  return `pbkdf2$sha256$120000$${salt}$${hash}`.replace('$$', '$').replace('$$', '$');
}

export function verifyPassword(password, stored) {
  // Accept both current format and any legacy variants that accidentally included empty segments.
  const parts = stored.split('$').filter((p) => p.length > 0);
  // pbkdf2, sha256, iterations, salt, hash
  if (parts.length !== 5) return false;
  const [scheme, algo, iterStr, salt, hashHex] = parts;
  if (scheme !== 'pbkdf2') return false;
  if (algo !== 'sha256') return false;
  const iterations = Number(iterStr);
  if (!Number.isFinite(iterations) || iterations <= 0) return false;
  const actual = crypto
    .pbkdf2Sync(password, salt, iterations, 32, 'sha256')
    .toString('hex');
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(hashHex, 'hex'));
}

export function signToken(payload, { expiresIn = '7d' } = {}) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn, issuer: JWT_ISSUER });
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET, { issuer: JWT_ISSUER });
}

export function authMiddleware(db) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'UNAUTHENTICATED' });
    try {
      const decoded = verifyToken(token);
      const user = db
        .prepare('SELECT id, email, username, created_at FROM users WHERE id = ?')
        .get(decoded.sub);
      if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
      req.user = user;
      next();
    } catch {
      return res.status(401).json({ error: 'UNAUTHENTICATED' });
    }
  };
}

