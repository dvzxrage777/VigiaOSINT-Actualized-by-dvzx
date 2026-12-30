import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response, type RequestHandler } from 'express';
import { dbGet, dbRun, getOrCreateSessionSecret, pool } from './db';

const router = express.Router();
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const PIN_MAX_ATTEMPTS = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const PIN_RE = /^[1-9]{6}$/;
const ALLOWED_THEMES = new Set(['oathnet', 'obsidian', 'cobalt', 'light']);
let sessionSecret = process.env.SESSION_SECRET || '';

type TokenStage = 'pin_setup' | 'pin_verify' | 'app';
type PinChallengeStep = 'setup' | 'verify';

interface TokenPayload {
  uid: string;
  stage: TokenStage;
  exp: number;
}

export interface AuthenticatedUser {
  id: string;
  username: string;
  name: string;
  theme: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

interface UserRow {
  id: string;
  username: string;
  name: string;
  password_hash: string;
  pin_hash: string | null;
  pin_failed_attempts: number;
  pin_locked_until: number | null;
  theme: string;
}

export async function initializeAuth(): Promise<void> {
  if (!sessionSecret) sessionSecret = await getOrCreateSessionSecret();
}

function validateStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 128 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function hashSecret(value: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(value, salt, 64, (error, derived) => {
      if (error) reject(error);
      else resolve(`${salt}:${derived.toString('hex')}`);
    });
  });
}

function verifySecret(value: string, stored: string): Promise<boolean> {
  return new Promise((resolve) => {
    const [salt, keyHex] = stored.split(':');
    if (!salt || !keyHex || !/^[0-9a-f]{128}$/i.test(keyHex)) {
      resolve(false);
      return;
    }
    crypto.scrypt(value, salt, 64, (error, derived) => {
      if (error) {
        resolve(false);
        return;
      }
      const storedBuffer = Buffer.from(keyHex, 'hex');
      if (storedBuffer.length !== derived.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(storedBuffer, derived));
    });
  });
}

function signToken(userId: string, stage: TokenStage, ttlMs: number): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, stage, exp: Date.now() + ttlMs } satisfies TokenPayload),
    'utf8',
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyToken(token: string): TokenPayload | null {
  if (!sessionSecret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  const expected = crypto.createHmac('sha256', sessionSecret).update(encodedPayload).digest('base64url');
  const actualBuffer = Buffer.from(signature, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as Partial<TokenPayload>;
    if (
      typeof payload.uid !== 'string' ||
      !payload.uid ||
      !['pin_setup', 'pin_verify', 'app'].includes(String(payload.stage)) ||
      typeof payload.exp !== 'number' ||
      payload.exp < Date.now()
    ) return null;
    return payload as TokenPayload;
  } catch {
    return null;
  }
}

function bearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 10 && token.length < 4096 ? token : null;
}

function apiUser(row: Pick<UserRow, 'id' | 'username' | 'theme'>) {
  return { id: row.id, username: row.username, displayName: row.username, theme: row.theme };
}

export const requireBearerAuth: RequestHandler = async (request, res, next) => {
  const req = request as AuthRequest;
  try {
    const token = bearerToken(req);
    const payload = token ? verifyToken(token) : null;
    if (!payload || payload.stage !== 'app') {
      res.status(401).json({ error: 'Autenticação completa com PIN necessária.' });
      return;
    }
    const row = await dbGet<{ id: string; username: string | null; name: string; theme: string; pin_hash: string | null }>(
      'SELECT id, username, name, theme, pin_hash FROM users WHERE id = ?',
      [payload.uid],
    );
    if (!row?.username || !row.pin_hash) {
      res.status(401).json({ error: 'Sessão inválida ou conta ainda não protegida por PIN.' });
      return;
    }
    req.authUser = { id: row.id, username: row.username, name: row.name, theme: row.theme };
    next();
  } catch {
    res.status(503).json({ error: 'Não foi possível validar a sessão agora.' });
  }
};

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const authRateLimit: RequestHandler = (req, res, next) => {
  const now = Date.now();
  const forwarded = req.headers['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : undefined) || req.socket.remoteAddress || 'unknown';
  const current = rateBuckets.get(ip);
  if (!current || now > current.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    if (rateBuckets.size > 5000) {
      for (const [key, value] of rateBuckets) if (now > value.resetAt) rateBuckets.delete(key);
    }
    next();
    return;
  }
  if (current.count >= 20) {
    res.status(429).json({ error: 'Muitas tentativas em sequência. Aguarde um minuto e tente novamente.' });
    return;
  }
  current.count += 1;
  next();
};

function challengeUserId(req: Request, res: Response, expectedStage: Exclude<TokenStage, 'app'>): string | null {
  const token = bearerToken(req);
  const payload = token ? verifyToken(token) : null;
  if (!payload || payload.stage !== expectedStage) {
    res.status(401).json({ error: 'Desafio de autenticação inválido ou expirado. Entre novamente.' });
    return null;
  }
  return payload.uid;
}

function tokenResponse(row: Pick<UserRow, 'id' | 'username' | 'theme'>) {
  return {
    token: signToken(row.id, 'app', SESSION_TTL_MS),
    user: apiUser(row),
  };
}

router.post('/api/auth/signup', authRateLimit, async (req: Request, res: Response) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (!USERNAME_RE.test(username)) {
    res.status(400).json({ error: 'Use um nome de usuário de 3 a 32 caracteres: letras, números, ponto, hífen ou sublinhado.' });
    return;
  }
  if (!validateStrongPassword(password)) {
    res.status(400).json({ error: 'A senha precisa ter 8–128 caracteres, maiúscula, minúscula, número e caractere especial.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'As senhas não correspondem.' });
    return;
  }

  try {
    const existing = await dbGet<{ id: string }>('SELECT id FROM users WHERE username = ?', [username]);
    if (existing) {
      res.status(409).json({ error: 'Esse nome de usuário já está em uso. Escolha outro.' });
      return;
    }
    const userId = `u_${crypto.randomBytes(12).toString('hex')}`;
    const now = new Date().toISOString();
    const passwordHash = await hashSecret(password);
    await dbRun(
      `INSERT INTO users (id, username, email, name, password_hash, pin_hash, verified, theme, created_at, updated_at)
       VALUES (?, ?, NULL, ?, ?, NULL, 1, 'oathnet', ?, ?)`,
      [userId, username, username, passwordHash, now, now],
    );
    const row = { id: userId, username, theme: 'oathnet' };
    res.status(201).json({
      challengeToken: signToken(userId, 'pin_setup', CHALLENGE_TTL_MS),
      step: 'setup',
      user: apiUser(row),
    });
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : '';
    if (code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'Esse nome de usuário já está em uso. Escolha outro.' });
      return;
    }
    console.error('Signup error:', code || (error instanceof Error ? error.message : 'unknown'));
    res.status(500).json({ error: 'Não foi possível criar a conta agora.' });
  }
});

router.post('/api/auth/signin', authRateLimit, async (req: Request, res: Response) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!USERNAME_RE.test(username) || !password || password.length > 128) {
    res.status(400).json({ error: 'Informe seu nome de usuário e senha.' });
    return;
  }

  try {
    const row = await dbGet<UserRow>(
      'SELECT id, username, name, password_hash, pin_hash, pin_failed_attempts, pin_locked_until, theme FROM users WHERE username = ?',
      [username],
    );
    if (!row || !(await verifySecret(password, row.password_hash))) {
      res.status(401).json({ error: 'Nome de usuário ou senha incorretos.' });
      return;
    }
    const step: PinChallengeStep = row.pin_hash ? 'verify' : 'setup';
    res.json({
      challengeToken: signToken(row.id, step === 'verify' ? 'pin_verify' : 'pin_setup', CHALLENGE_TTL_MS),
      step,
      user: apiUser(row),
    });
  } catch (error) {
    console.error('Signin error:', error instanceof Error ? error.message : 'unknown');
    res.status(503).json({ error: 'Não foi possível validar o login agora.' });
  }
});

router.post('/api/auth/pin/setup', authRateLimit, async (req: Request, res: Response) => {
  const userId = challengeUserId(req, res, 'pin_setup');
  if (!userId) return;
  const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
  const confirmPin = typeof req.body?.confirmPin === 'string' ? req.body.confirmPin : '';
  if (!PIN_RE.test(pin)) {
    res.status(400).json({ error: 'O PIN deve conter exatamente seis dígitos de 1 a 9.' });
    return;
  }
  if (pin !== confirmPin) {
    res.status(400).json({ error: 'Os PINs não correspondem.' });
    return;
  }

  try {
    const row = await dbGet<{ id: string; username: string; theme: string; pin_hash: string | null }>(
      'SELECT id, username, theme, pin_hash FROM users WHERE id = ?',
      [userId],
    );
    if (!row) {
      res.status(401).json({ error: 'Conta não encontrada. Entre novamente.' });
      return;
    }
    if (row.pin_hash) {
      res.status(409).json({ error: 'O PIN já foi configurado. Entre novamente para validá-lo.' });
      return;
    }
    const pinHash = await hashSecret(pin);
    const updated = await dbRun(
      'UPDATE users SET pin_hash = ?, pin_failed_attempts = 0, pin_locked_until = NULL, updated_at = ? WHERE id = ? AND pin_hash IS NULL',
      [pinHash, new Date().toISOString(), userId],
    );
    if (!updated.affectedRows) {
      res.status(409).json({ error: 'O PIN já foi configurado. Entre novamente para validá-lo.' });
      return;
    }
    res.json(tokenResponse(row));
  } catch (error) {
    console.error('PIN setup error:', error instanceof Error ? error.message : 'unknown');
    res.status(503).json({ error: 'Não foi possível salvar o PIN agora.' });
  }
});

router.post('/api/auth/pin/verify', authRateLimit, async (req: Request, res: Response) => {
  const userId = challengeUserId(req, res, 'pin_verify');
  if (!userId) return;
  const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
  if (!PIN_RE.test(pin)) {
    res.status(400).json({ error: 'O PIN deve conter exatamente seis dígitos de 1 a 9.' });
    return;
  }

  try {
    const row = await dbGet<UserRow>(
      'SELECT id, username, name, theme, password_hash, pin_hash, pin_failed_attempts, pin_locked_until FROM users WHERE id = ?',
      [userId],
    );
    if (!row?.pin_hash) {
      res.status(409).json({ error: 'O PIN ainda não foi configurado. Entre novamente para criá-lo.' });
      return;
    }
    const now = Date.now();
    const lockedUntil = Number(row.pin_locked_until || 0);
    if (lockedUntil > now) {
      const seconds = Math.ceil((lockedUntil - now) / 1000);
      res.status(429).json({ error: `Muitas tentativas. Tente novamente em ${seconds} segundos.` });
      return;
    }

    if (!(await verifySecret(pin, row.pin_hash))) {
      const priorAttempts = lockedUntil > 0 && lockedUntil <= now ? 0 : Number(row.pin_failed_attempts || 0);
      const failures = priorAttempts + 1;
      const nextLock = failures >= PIN_MAX_ATTEMPTS ? now + PIN_LOCK_MS : null;
      await dbRun(
        'UPDATE users SET pin_failed_attempts = ?, pin_locked_until = ?, updated_at = ? WHERE id = ?',
        [failures, nextLock, new Date().toISOString(), userId],
      );
      if (nextLock) {
        res.status(429).json({ error: 'PIN bloqueado após cinco tentativas. Tente novamente em cinco minutos.' });
      } else {
        res.status(401).json({ error: `PIN incorreto. Restam ${PIN_MAX_ATTEMPTS - failures} tentativa(s).` });
      }
      return;
    }

    await dbRun('UPDATE users SET pin_failed_attempts = 0, pin_locked_until = NULL WHERE id = ?', [userId]);
    res.json(tokenResponse(row));
  } catch (error) {
    console.error('PIN verification error:', error instanceof Error ? error.message : 'unknown');
    res.status(503).json({ error: 'Não foi possível validar o PIN agora.' });
  }
});

router.get('/api/auth/me', requireBearerAuth, (request, res) => {
  const user = (request as AuthRequest).authUser!;
  res.json({ user: apiUser(user) });
});

router.put('/api/user/profile', requireBearerAuth, authRateLimit, async (request, res) => {
  const req = request as AuthRequest;
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  if (!USERNAME_RE.test(username)) {
    res.status(400).json({ error: 'Use um nome de usuário de 3 a 32 caracteres: letras, números, ponto, hífen ou sublinhado.' });
    return;
  }
  try {
    const existing = await dbGet<{ id: string }>('SELECT id FROM users WHERE username = ?', [username]);
    if (existing && existing.id !== req.authUser!.id) {
      res.status(409).json({ error: 'Esse nome de usuário já está em uso.' });
      return;
    }
    await dbRun('UPDATE users SET username = ?, name = ?, updated_at = ? WHERE id = ?', [username, username, new Date().toISOString(), req.authUser!.id]);
    res.json({ ok: true, user: { id: req.authUser!.id, username, displayName: username, theme: req.authUser!.theme } });
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : '';
    if (code === 'ER_DUP_ENTRY') {
      res.status(409).json({ error: 'Esse nome de usuário já está em uso.' });
      return;
    }
    res.status(503).json({ error: 'Não foi possível atualizar o nome de usuário agora.' });
  }
});

router.put('/api/user/password', requireBearerAuth, authRateLimit, async (request, res) => {
  const req = request as AuthRequest;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  if (!currentPassword || !validateStrongPassword(newPassword)) {
    res.status(400).json({ error: 'A nova senha precisa ter 8–128 caracteres, maiúscula, minúscula, número e caractere especial.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'As novas senhas não correspondem.' });
    return;
  }
  try {
    const account = await dbGet<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', [req.authUser!.id]);
    if (!account || !(await verifySecret(currentPassword, account.password_hash))) {
      res.status(401).json({ error: 'A senha atual está incorreta.' });
      return;
    }
    const passwordHash = await hashSecret(newPassword);
    await dbRun('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [passwordHash, new Date().toISOString(), req.authUser!.id]);
    res.json({ ok: true, message: 'Senha atualizada com sucesso.' });
  } catch {
    res.status(503).json({ error: 'Não foi possível atualizar a senha agora.' });
  }
});

router.delete('/api/user/account', requireBearerAuth, authRateLimit, async (request, res) => {
  const req = request as AuthRequest;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  if (!currentPassword) {
    res.status(400).json({ error: 'Informe sua senha atual para confirmar a exclusão.' });
    return;
  }
  try {
    const account = await dbGet<{ password_hash: string; email: string | null }>(
      'SELECT password_hash, email FROM users WHERE id = ?',
      [req.authUser!.id],
    );
    if (!account || !(await verifySecret(currentPassword, account.password_hash))) {
      res.status(401).json({ error: 'A senha atual está incorreta.' });
      return;
    }
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      if (account.email) await connection.query('DELETE FROM verification_codes WHERE email = ?', [account.email]);
      await connection.query('DELETE FROM pending_email_changes WHERE user_id = ?', [req.authUser!.id]);
      const [result] = await connection.query('DELETE FROM users WHERE id = ?', [req.authUser!.id]);
      const affectedRows = (result as { affectedRows?: number }).affectedRows || 0;
      if (!affectedRows) throw new Error('account_not_found');
      await connection.commit();
      res.json({ ok: true, message: 'Conta e dados associados excluídos.' });
    } catch (error) {
      await connection.rollback().catch(() => undefined);
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : 'account_delete_failed';
    console.error('Account deletion failed:', code);
    res.status(500).json({ error: 'Não foi possível excluir a conta agora. Tente novamente.' });
  }
});

router.put('/api/user/theme', requireBearerAuth, async (request, res) => {
  const req = request as AuthRequest;
  const theme = typeof req.body?.theme === 'string' ? req.body.theme : '';
  if (!ALLOWED_THEMES.has(theme)) {
    res.status(400).json({ error: 'Tema inválido.' });
    return;
  }
  await dbRun('UPDATE users SET theme = ?, updated_at = ? WHERE id = ?', [theme, new Date().toISOString(), req.authUser!.id]);
  res.json({ ok: true, theme });
});

export const authRouter = router;
