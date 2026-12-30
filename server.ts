import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import crypto from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initDatabase, dbGet, dbQuery, dbRun } from './db';
import { authRouter, initializeAuth, requireBearerAuth, type AuthRequest } from './server-auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const USER_AGENT = 'VigiaOSINT/1.0 (+public-breach-intelligence)';
const ALLOWED_ASSET_TYPES = new Set(['email', 'domain', 'username', 'ip']);
const ALLOWED_STATUSES = new Set(['clean', 'exposed', 'info', 'warning']);

interface CachedBreach {
  name: string;
  title: string;
  domain: string;
  breachDate: string;
  addedDate: string;
  modifiedDate: string;
  pwnCount: number;
  description: string;
  dataClasses: string[];
  isVerified: boolean;
  isFabricated: boolean;
  isSensitive: boolean;
  isRetired: boolean;
  isSpamList: boolean;
  isMalware: boolean;
  isStealerLog: boolean;
  logoPath: string;
}

interface CatalogStats {
  totalBreaches: number;
  verifiedBreaches: number;
  sensitiveBreaches: number;
  totalExposedAccounts: number;
  breachesLast12Months: number;
  latestBreachDate: string;
  yearlyTrend: Array<{ year: string; breaches: number; accounts: number }>;
  topDataClasses: Array<{ key: string; count: number }>;
}

interface BreachesCache {
  breaches: CachedBreach[];
  stats: CatalogStats;
  lastUpdated: string;
  fetchedAtMs: number;
  byNameLower: Map<string, CachedBreach>;
  byTitleLower: Map<string, CachedBreach>;
}

const BREACH_CACHE_TTL_MS = 30 * 60 * 1000;
let breachesCache: BreachesCache | null = null;
let breachesInFlight: Promise<BreachesCache> | null = null;

// Simple sliding window in-memory rate limiter per IP
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : undefined) ||
    req.socket.remoteAddress ||
    'unknown';
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    next();
    return;
  }
  if (entry.count >= 120) {
    res.status(429).json({
      error: 'Limite de consultas por minuto atingido. Aguarde alguns instantes e tente novamente.',
    });
    return;
  }
  entry.count += 1;
  next();
}

function stripHtml(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeHttpsUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 8000,
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function buildCatalogStats(breaches: CachedBreach[]): CatalogStats {
  const yearMap = new Map<string, { breaches: number; accounts: number }>();
  const classMap = new Map<string, number>();
  let verifiedBreaches = 0;
  let sensitiveBreaches = 0;
  let totalExposedAccounts = 0;
  let breachesLast12Months = 0;
  let latestBreachDate = '';

  const twelveMonthsAgo = new Date();
  twelveMonthsAgo.setFullYear(twelveMonthsAgo.getFullYear() - 1);
  const cutoffIso = twelveMonthsAgo.toISOString().slice(0, 10);

  for (const b of breaches) {
    if (b.isVerified) verifiedBreaches += 1;
    if (b.isSensitive) sensitiveBreaches += 1;
    totalExposedAccounts += b.pwnCount;

    if (b.breachDate && b.breachDate > latestBreachDate) {
      latestBreachDate = b.breachDate;
    }
    if (b.breachDate && b.breachDate >= cutoffIso) {
      breachesLast12Months += 1;
    }

    const year = b.breachDate ? b.breachDate.slice(0, 4) : '';
    if (/^\d{4}$/.test(year)) {
      const curr = yearMap.get(year) || { breaches: 0, accounts: 0 };
      curr.breaches += 1;
      curr.accounts += b.pwnCount;
      yearMap.set(year, curr);
    }

    for (const cls of b.dataClasses) {
      classMap.set(cls, (classMap.get(cls) || 0) + 1);
    }
  }

  const yearlyTrend = Array.from(yearMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, val]) => ({ year, breaches: val.breaches, accounts: val.accounts }));

  const topDataClasses = Array.from(classMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([key, count]) => ({ key, count }));

  return {
    totalBreaches: breaches.length,
    verifiedBreaches,
    sensitiveBreaches,
    totalExposedAccounts,
    breachesLast12Months,
    latestBreachDate,
    yearlyTrend,
    topDataClasses,
  };
}

async function getBreachesCatalog(forceRefresh = false): Promise<BreachesCache> {
  const now = Date.now();
  if (
    breachesCache &&
    !forceRefresh &&
    now - breachesCache.fetchedAtMs < BREACH_CACHE_TTL_MS
  ) {
    return breachesCache;
  }
  if (breachesCache && forceRefresh && now - breachesCache.fetchedAtMs < 60_000) {
    return breachesCache;
  }
  if (breachesInFlight) {
    return breachesInFlight;
  }

  breachesInFlight = (async () => {
    try {
      const res = await fetchWithTimeout(
        'https://haveibeenpwned.com/api/v3/breaches',
        { headers: { Accept: 'application/json' } },
        12_000,
      );
      if (!res.ok) {
        throw new Error(`Upstream HIBP status ${res.status}`);
      }
      const raw = (await res.json()) as unknown;
      if (!Array.isArray(raw)) {
        throw new Error('Formato inesperado do catálogo público.');
      }

      const breaches: CachedBreach[] = raw
        .map((item: Record<string, unknown>): CachedBreach => ({
          name: String(item.Name || ''),
          title: String(item.Title || item.Name || ''),
          domain: String(item.Domain || ''),
          breachDate: String(item.BreachDate || ''),
          addedDate: String(item.AddedDate || ''),
          modifiedDate: String(item.ModifiedDate || ''),
          pwnCount: Number(item.PwnCount) || 0,
          description: stripHtml(item.Description),
          dataClasses: Array.isArray(item.DataClasses)
            ? item.DataClasses.map((d) => String(d))
            : [],
          isVerified: Boolean(item.IsVerified),
          isFabricated: Boolean(item.IsFabricated),
          isSensitive: Boolean(item.IsSensitive),
          isRetired: Boolean(item.IsRetired),
          isSpamList: Boolean(item.IsSpamList),
          isMalware: Boolean(item.IsMalware),
          isStealerLog: Boolean(item.IsStealerLog),
          logoPath: safeHttpsUrl(item.LogoPath),
        }))
        .sort((a, b) => b.breachDate.localeCompare(a.breachDate));

      const byNameLower = new Map<string, CachedBreach>();
      const byTitleLower = new Map<string, CachedBreach>();
      for (const b of breaches) {
        if (b.name) byNameLower.set(b.name.toLowerCase(), b);
        if (b.title) byTitleLower.set(b.title.toLowerCase(), b);
      }

      const cache: BreachesCache = {
        breaches,
        stats: buildCatalogStats(breaches),
        lastUpdated: new Date().toISOString(),
        fetchedAtMs: Date.now(),
        byNameLower,
        byTitleLower,
      };
      breachesCache = cache;
      return cache;
    } catch (err) {
      if (breachesCache) {
        return breachesCache;
      }
      throw err;
    } finally {
      breachesInFlight = null;
    }
  })();

  return breachesInFlight;
}

const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const DOMAIN_RE = /^(?=.{4,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;
const SHA1_PREFIX_RE = /^[0-9A-Fa-f]{5}$/;
const USERNAME_RE = /^[a-zA-Z0-9._-]{2,39}$/;

function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // Link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && parts[2] === 100) return true;
    if (a === 203 && b === 0 && parts[2] === 113) return true;
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
    if (lower.startsWith('fe80') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // Link-local
    if (lower.startsWith('ff')) return true; // Multicast
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateOrReservedIp(mapped);
    }
    if (lower.startsWith('2001:db8')) return true;
    return false;
  }
  return true;
}

function isDisallowedDomain(domain: string): boolean {
  const lower = domain.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.arpa') ||
    lower.endsWith('.lan') ||
    lower.endsWith('.home')
  ) {
    return true;
  }
  return false;
}

interface DohAnswer {
  name?: string;
  type?: number;
  TTL?: number;
  data?: string;
}

async function queryDns(
  name: string,
  type: 'A' | 'AAAA' | 'MX' | 'NS' | 'TXT' | 'PTR',
): Promise<Array<{ type: string; value: string; ttl: number }>> {
  try {
    const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`;
    const res = await fetchWithTimeout(
      url,
      { headers: { Accept: 'application/dns-json' } },
      6000,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { Answer?: DohAnswer[] };
    if (!Array.isArray(data.Answer)) return [];
    return data.Answer.filter((a) => typeof a.data === 'string').map((a) => ({
      type,
      value: String(a.data).replace(/^"|"$/g, ''),
      ttl: Number(a.TTL) || 0,
    }));
  } catch {
    return [];
  }
}

function parseMxRecords(records: Array<{ value: string; ttl: number }>) {
  return records
    .map((r) => {
      const parts = r.value.trim().split(/\s+/);
      const priority = Number(parts[0]) || 0;
      const exchange = (parts[1] || r.value).replace(/\.$/, '');
      return { exchange, priority, ttl: r.ttl };
    })
    .sort((a, b) => a.priority - b.priority);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

// Security headers (no X-Frame-Options so iframe preview works cleanly)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use('/api', rateLimit);
app.use(authRouter);

// 1. Live Global Breach Catalog (Have I Been Pwned public API v3)
app.get('/api/breaches', async (req: Request, res: Response) => {
  try {
    const force = req.query.refresh === '1';
    const data = await getBreachesCatalog(force);
    res.json({
      breaches: data.breaches,
      stats: data.stats,
      lastUpdated: data.lastUpdated,
      source: 'Have I Been Pwned — Catálogo Público',
    });
  } catch (err) {
    console.error('Error fetching HIBP catalog:', err);
    res.status(502).json({
      error:
        'Não foi possível carregar o catálogo público de vazamentos no momento. Tente novamente em instantes.',
    });
  }
});

class RouteError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function performEmailCheck(rawEmailInput: string) {
  const rawEmail = rawEmailInput.trim().toLowerCase();
  if (!rawEmail || rawEmail.length > 254 || !EMAIL_RE.test(rawEmail)) {
    throw new RouteError(400, 'Informe um endereço de e-mail válido.');
  }

  const domain = rawEmail.split('@')[1] || '';
  const encodedEmail = encodeURIComponent(rawEmail);

  const [checkRes, analyticsRes, mxRaw, catalogResult] = await Promise.all([
    fetchWithTimeout(
      `https://api.xposedornot.com/v1/check-email/${encodedEmail}`,
      { headers: { Accept: 'application/json' } },
      9000,
    ).catch(() => null),
    fetchWithTimeout(
      `https://api.xposedornot.com/v1/breach-analytics?email=${encodedEmail}`,
      { headers: { Accept: 'application/json' } },
      9000,
    ).catch(() => null),
    DOMAIN_RE.test(domain) && !isDisallowedDomain(domain)
      ? queryDns(domain, 'MX')
      : Promise.resolve([]),
    getBreachesCatalog(false).catch(() => null),
  ]);

  const mxRecords = parseMxRecords(mxRaw).map(({ exchange, priority }) => ({
    exchange,
    priority,
  }));

  if (!checkRes && !analyticsRes) {
    return {
      email: rawEmail,
      domain,
      status: 'unavailable' as const,
      message:
        'A base pública de consulta de e-mails (XposedOrNot) está temporariamente inacessível. Tente novamente em alguns instantes.',
      checkedAt: new Date().toISOString(),
      source: 'XposedOrNot + Have I Been Pwned',
      breachCount: 0,
      breaches: [],
      exposedDataTypes: [],
      riskScore: null,
      mxRecords,
      hasMailServer: mxRecords.length > 0,
      pasteCount: 0,
    };
  }

  if (checkRes && checkRes.status === 429) {
    throw new RouteError(
      429,
      'A API pública de consulta de e-mails limitou requisições temporariamente. Aguarde alguns segundos.',
    );
  }

  const foundNames = new Set<string>();
  const analyticsDetails = new Map<
    string,
    {
      industry?: string | null;
      details?: string | null;
      domain?: string | null;
      xposedDate?: string | null;
      xposedRecords?: number | null;
      xposedData?: string[];
      verified?: boolean | null;
    }
  >();

  const exposedDataTypesSet = new Set<string>();
  let riskScore: { label: string; score: number | null } | null = null;
  let pasteCount = 0;

  if (checkRes && checkRes.ok) {
    const checkJson = (await checkRes.json().catch(() => null)) as {
      breaches?: Array<string[] | string>;
      Error?: string;
    } | null;
    if (checkJson && Array.isArray(checkJson.breaches)) {
      for (const group of checkJson.breaches) {
        if (Array.isArray(group)) {
          for (const name of group) {
            if (typeof name === 'string' && name.trim()) {
              foundNames.add(name.trim());
            }
          }
        } else if (typeof group === 'string' && group.trim()) {
          foundNames.add(group.trim());
        }
      }
    }
  }

  if (analyticsRes && analyticsRes.ok) {
    const analyticsJson = (await analyticsRes.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    const exposedBreaches = analyticsJson?.ExposedBreaches as
      | { breaches_details?: Array<Record<string, unknown>> }
      | undefined;
    if (Array.isArray(exposedBreaches?.breaches_details)) {
      for (const item of exposedBreaches.breaches_details) {
        const bName = String(item.breach || '').trim();
        if (!bName) continue;
        foundNames.add(bName);
        const xData =
          typeof item.xposed_data === 'string'
            ? item.xposed_data
                .split(';')
                .map((s) => s.trim())
                .filter(Boolean)
            : [];
        for (const d of xData) exposedDataTypesSet.add(d);
        analyticsDetails.set(bName.toLowerCase(), {
          industry: item.industry ? String(item.industry) : null,
          details: item.details ? stripHtml(item.details) : null,
          domain: item.domain ? String(item.domain) : null,
          xposedDate: item.xposed_date ? String(item.xposed_date) : null,
          xposedRecords: Number(item.xposed_records) || null,
          xposedData: xData,
          verified:
            typeof item.verified === 'string'
              ? item.verified.toLowerCase() === 'yes'
              : null,
        });
      }
    }

    const breachMetrics = analyticsJson?.BreachMetrics as
      | { risk?: Array<{ risk_label?: string; risk_score?: number }> }
      | undefined;
    const riskItem = breachMetrics?.risk?.[0];
    if (riskItem && riskItem.risk_label) {
      riskScore = {
        label: String(riskItem.risk_label),
        score: typeof riskItem.risk_score === 'number' ? riskItem.risk_score : null,
      };
    }

    const pastesSummary = analyticsJson?.PastesSummary as { cnt?: number } | undefined;
    if (pastesSummary && typeof pastesSummary.cnt === 'number') {
      pasteCount = pastesSummary.cnt;
    }
  }

  const breaches = Array.from(foundNames).map((name) => {
    const lower = name.toLowerCase();
    const hibp =
      catalogResult?.byNameLower.get(lower) ||
      catalogResult?.byTitleLower.get(lower) ||
      null;
    const xon = analyticsDetails.get(lower);

    const dataClasses =
      hibp?.dataClasses && hibp.dataClasses.length > 0
        ? hibp.dataClasses
        : xon?.xposedData || [];
    for (const cls of dataClasses) exposedDataTypesSet.add(cls);

    if (hibp) {
      return {
        name: hibp.name,
        title: hibp.title,
        domain: hibp.domain || xon?.domain || null,
        breachDate: hibp.breachDate || xon?.xposedDate || null,
        pwnCount: hibp.pwnCount || xon?.xposedRecords || null,
        description: hibp.description || xon?.details || null,
        dataClasses,
        isVerified: hibp.isVerified,
        isSensitive: hibp.isSensitive,
        source: 'hibp-enriched' as const,
        industry: xon?.industry || null,
      };
    }

    return {
      name,
      title: name,
      domain: xon?.domain || null,
      breachDate: xon?.xposedDate || null,
      pwnCount: xon?.xposedRecords || null,
      description: xon?.details || null,
      dataClasses,
      isVerified: xon?.verified ?? null,
      isSensitive: null,
      source: 'xposedornot' as const,
      industry: xon?.industry || null,
    };
  });

  breaches.sort((a, b) => (b.breachDate || '').localeCompare(a.breachDate || ''));

  const isExplicitlyClean =
    breaches.length === 0 &&
    ((checkRes && (checkRes.status === 404 || checkRes.ok)) ||
      (analyticsRes && (analyticsRes.status === 404 || analyticsRes.ok)));

  if (breaches.length === 0 && !isExplicitlyClean) {
    return {
      email: rawEmail,
      domain,
      status: 'unavailable' as const,
      message: 'Não foi possível concluir a verificação na fonte pública neste momento.',
      checkedAt: new Date().toISOString(),
      source: 'XposedOrNot + Have I Been Pwned',
      breachCount: 0,
      breaches: [],
      exposedDataTypes: [],
      riskScore: null,
      mxRecords,
      hasMailServer: mxRecords.length > 0,
      pasteCount: 0,
    };
  }

  return {
    email: rawEmail,
    domain,
    status: breaches.length > 0 ? ('exposed' as const) : ('clean' as const),
    checkedAt: new Date().toISOString(),
    source: 'XposedOrNot + Have I Been Pwned',
    breachCount: breaches.length,
    breaches,
    exposedDataTypes: Array.from(exposedDataTypesSet),
    riskScore,
    mxRecords,
    hasMailServer: mxRecords.length > 0,
    pasteCount,
  };
}

// 2. Live Email Breach Check (XposedOrNot public API + HIBP enrichment + DNS MX)
app.get('/api/check-email', requireBearerAuth, async (req: Request, res: Response) => {
  const rawEmail = typeof req.query.email === 'string' ? req.query.email : '';
  try {
    const result = await performEmailCheck(rawEmail);
    res.json(result);
  } catch (err) {
    if (err instanceof RouteError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Error in /api/check-email:', err);
    res.status(502).json({
      error: 'Erro ao consultar fontes públicas de vazamento de e-mail.',
    });
  }
});

// 3. Password Breach Check — k-Anonymity SHA-1 prefix proxy (zero-knowledge!)
app.get('/api/check-password', requireBearerAuth, async (req: Request, res: Response) => {
  const prefix = typeof req.query.prefix === 'string' ? req.query.prefix.trim().toUpperCase() : '';
  if (!SHA1_PREFIX_RE.test(prefix)) {
    res.status(400).json({ error: 'Prefixo SHA-1 inválido (use exatamente 5 caracteres hexadecimais).' });
    return;
  }

  try {
    const response = await fetchWithTimeout(
      `https://api.pwnedpasswords.com/range/${prefix}`,
      { headers: { 'Add-Padding': 'true' } },
      8000,
    );
    if (!response.ok) {
      res.status(502).json({ error: 'Serviço Pwned Passwords temporariamente indisponível.' });
      return;
    }
    const text = await response.text();
    const suffixes = text
      .split(/\r?\n/)
      .map((line) => {
        const [suffix, countStr] = line.trim().split(':');
        if (!suffix || !/^[0-9A-F]{35}$/i.test(suffix)) return null;
        return { suffix: suffix.toUpperCase(), count: Number(countStr) || 0 };
      })
      .filter((item): item is { suffix: string; count: number } => item !== null && item.count > 0);

    res.json({
      prefix,
      suffixes,
      checkedAt: new Date().toISOString(),
      source: 'Pwned Passwords (k-Anonimato)',
    });
  } catch (err) {
    console.error('Error in /api/check-password:', err);
    res.status(502).json({ error: 'Não foi possível verificar o prefixo da senha agora.' });
  }
});

function cleanDomainInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
    .replace(/\.$/, '');
}

async function performDomainRecon(rawInput: string) {
  const cleaned = cleanDomainInput(rawInput);

  if (!cleaned || !DOMAIN_RE.test(cleaned) || isDisallowedDomain(cleaned) || net.isIP(cleaned)) {
    throw new RouteError(400, 'Informe um domínio público válido (ex.: exemplo.com).');
  }

  // Strip leading "www." for CT subdomain / breach catalog matching while resolving DNS on exact host
  const apexCandidate = cleaned.startsWith('www.') ? cleaned.slice(4) : cleaned;
  const reconDomain = DOMAIN_RE.test(apexCandidate) ? apexCandidate : cleaned;

  const [a, aaaa, mxRaw, ns, txt, dmarc, rdapRes, crtRes, catalogResult] = await Promise.all([
    queryDns(cleaned, 'A'),
    queryDns(cleaned, 'AAAA'),
    queryDns(reconDomain, 'MX'),
    queryDns(reconDomain, 'NS'),
    queryDns(reconDomain, 'TXT'),
    queryDns(`_dmarc.${reconDomain}`, 'TXT'),
    fetchWithTimeout(
      `https://rdap.org/domain/${encodeURIComponent(reconDomain)}`,
      { headers: { Accept: 'application/rdap+json, application/json' } },
      7500,
    ).catch(() => null),
    fetchWithTimeout(
      `https://crt.sh/?q=${encodeURIComponent(`%.${reconDomain}`)}&output=json`,
      { headers: { Accept: 'application/json' } },
      9000,
    ).catch(() => null),
    getBreachesCatalog(false).catch(() => null),
  ]);

  const mx = parseMxRecords(mxRaw);
  const spfRecord = txt.find((r) => /^v=spf1\b/i.test(r.value))?.value || null;
  const dmarcRecord = dmarc.find((r) => /^v=dmarc1\b/i.test(r.value))?.value || null;
  const dmarcPolicyMatch = dmarcRecord?.match(/;\s*p=([a-z]+)/i) || dmarcRecord?.match(/\bp=([a-z]+)/i);
  const dmarcPolicy = dmarcPolicyMatch ? dmarcPolicyMatch[1].toLowerCase() : null;

  let rdap = {
    available: false,
    registrar: null as string | null,
    status: [] as string[],
    registeredAt: null as string | null,
    expiresAt: null as string | null,
    updatedAt: null as string | null,
    nameservers: [] as string[],
  };
  if (rdapRes && rdapRes.ok) {
    const rdapJson = (await rdapRes.json().catch(() => null)) as Record<string, unknown> | null;
    if (rdapJson) {
      const events = Array.isArray(rdapJson.events)
        ? (rdapJson.events as Array<{ eventAction?: string; eventDate?: string }>)
        : [];
      const getEvent = (action: string) =>
        events.find((e) => e.eventAction?.toLowerCase() === action)?.eventDate || null;

      let registrar: string | null = null;
      if (Array.isArray(rdapJson.entities)) {
        for (const ent of rdapJson.entities as Array<Record<string, unknown>>) {
          const roles = Array.isArray(ent.roles) ? ent.roles.map(String) : [];
          if (roles.includes('registrar')) {
            const vcard = Array.isArray(ent.vcardArray) ? ent.vcardArray[1] : null;
            if (Array.isArray(vcard)) {
              const fnRow = vcard.find((row) => Array.isArray(row) && row[0] === 'fn');
              if (Array.isArray(fnRow) && typeof fnRow[3] === 'string') {
                registrar = fnRow[3];
                break;
              }
            }
          }
        }
      }

      const nameservers = Array.isArray(rdapJson.nameservers)
        ? (rdapJson.nameservers as Array<{ ldhName?: string }>)
            .map((n) => (n.ldhName || '').toLowerCase())
            .filter(Boolean)
        : [];

      rdap = {
        available: true,
        registrar,
        status: Array.isArray(rdapJson.status) ? rdapJson.status.map(String) : [],
        registeredAt: getEvent('registration'),
        expiresAt: getEvent('expiration'),
        updatedAt: getEvent('last changed'),
        nameservers,
      };
    }
  }

  const subSet = new Set<string>();
  let subdomainsSourceAvailable = false;
  if (crtRes && crtRes.ok) {
    subdomainsSourceAvailable = true;
    const crtJson = (await crtRes.json().catch(() => null)) as Array<{ name_value?: string }> | null;
    if (Array.isArray(crtJson)) {
      for (const entry of crtJson.slice(0, 900)) {
        if (typeof entry.name_value !== 'string') continue;
        const names = entry.name_value.split(/\r?\n/);
        for (const n of names) {
          const candidate = n.trim().toLowerCase().replace(/^\*\./, '');
          if (
            candidate &&
            candidate !== reconDomain &&
            candidate.endsWith(`.${reconDomain}`) &&
            /^[a-z0-9.-]+$/.test(candidate)
          ) {
            subSet.add(candidate);
            if (subSet.size >= 100) break;
          }
        }
        if (subSet.size >= 100) break;
      }
    }
  }

  const matchingBreaches = catalogResult
    ? catalogResult.breaches.filter((b) => {
        const bDom = b.domain.toLowerCase();
        return bDom === reconDomain || bDom.endsWith(`.${reconDomain}`);
      })
    : [];

  return {
    domain: reconDomain,
    checkedAt: new Date().toISOString(),
    dns: { a, aaaa, mx, ns, txt, dmarc },
    emailSecurity: {
      hasSpf: Boolean(spfRecord),
      spfRecord,
      hasDmarc: Boolean(dmarcRecord),
      dmarcPolicy,
      dmarcRecord,
      mxCount: mx.length,
    },
    rdap,
    subdomains: Array.from(subSet).sort(),
    subdomainsSourceAvailable,
    breaches: matchingBreaches,
  };
}

// 4. Domain OSINT Reconnaissance (DNS, SPF/DMARC, RDAP, CT Subdomains, HIBP Catalog match)
app.get('/api/domain-recon', requireBearerAuth, async (req: Request, res: Response) => {
  const rawInput = typeof req.query.domain === 'string' ? req.query.domain : '';
  try {
    const result = await performDomainRecon(rawInput);
    res.json(result);
  } catch (err) {
    if (err instanceof RouteError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Error in /api/domain-recon:', err);
    res.status(502).json({ error: 'Erro ao coletar dados públicos do domínio.' });
  }
});

async function performIpIntel(rawIp: string) {
  const ip = rawIp.trim();
  const version = net.isIP(ip);
  if (version === 0) {
    throw new RouteError(400, 'Informe um endereço IPv4 ou IPv6 válido.');
  }
  if (isPrivateOrReservedIp(ip)) {
    throw new RouteError(
      400,
      'Endereços IP privados, locais ou reservados não são consultados em bases públicas.',
    );
  }

  const ptrName =
    version === 4 ? `${ip.split('.').reverse().join('.')}.in-addr.arpa` : null;

  const [geoRes, ptrRecords] = await Promise.all([
    fetchWithTimeout(
      `https://ipwho.is/${encodeURIComponent(ip)}?lang=pt-BR`,
      { headers: { Accept: 'application/json' } },
      8000,
    ),
    ptrName ? queryDns(ptrName, 'PTR') : Promise.resolve([]),
  ]);

  if (!geoRes.ok) {
    throw new RouteError(502, 'Serviço de inteligência de IP indisponível.');
  }

  const data = (await geoRes.json()) as Record<string, unknown>;
  if (data.success === false) {
    throw new RouteError(400, 'Não foi possível obter informações públicas para este IP.');
  }

  const connection = (data.connection || {}) as Record<string, unknown>;
  const timezone = (data.timezone || {}) as Record<string, unknown>;
  const flag = (data.flag || {}) as Record<string, unknown>;

  return {
    ip: String(data.ip || ip),
    checkedAt: new Date().toISOString(),
    version: Number(data.type === 'IPv6' ? 6 : 4) || version,
    country: data.country ? String(data.country) : null,
    countryCode: data.country_code ? String(data.country_code) : null,
    region: data.region ? String(data.region) : null,
    city: data.city ? String(data.city) : null,
    postal: data.postal ? String(data.postal) : null,
    latitude: typeof data.latitude === 'number' ? data.latitude : null,
    longitude: typeof data.longitude === 'number' ? data.longitude : null,
    timezone: timezone.id ? String(timezone.id) : null,
    asn: typeof connection.asn === 'number' ? connection.asn : null,
    org: connection.org ? String(connection.org) : null,
    isp: connection.isp ? String(connection.isp) : null,
    domain: connection.domain ? String(connection.domain) : null,
    reverseDns: ptrRecords.map((r) => r.value.replace(/\.$/, '')),
    isEu: Boolean(data.is_eu),
    flagEmoji: flag.emoji ? String(flag.emoji) : null,
  };
}

// 5. Public IP Intelligence
app.get('/api/ip-intel', requireBearerAuth, async (req: Request, res: Response) => {
  const ip = typeof req.query.ip === 'string' ? req.query.ip : '';
  try {
    const result = await performIpIntel(ip);
    res.json(result);
  } catch (err) {
    if (err instanceof RouteError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Error in /api/ip-intel:', err);
    res.status(502).json({ error: 'Erro ao consultar informações públicas deste IP.' });
  }
});

async function performUsernameCheck(rawUsername: string) {
  const username = rawUsername.trim().replace(/^@/, '');
  if (!USERNAME_RE.test(username)) {
    throw new RouteError(
      400,
      'Informe um nome de usuário válido (2 a 39 caracteres: letras, números, ponto, hífen ou underscore).',
    );
  }

  const encoded = encodeURIComponent(username);

  const checks = [
    (async () => {
      const profileUrl = `https://github.com/${encoded}`;
      try {
        const r = await fetchWithTimeout(
          `https://api.github.com/users/${encoded}`,
          { headers: { Accept: 'application/vnd.github+json' } },
          6000,
        );
        if (r.status === 404) {
          return { platform: 'GitHub', category: 'Código', status: 'not_found' as const, profileUrl };
        }
        if (!r.ok) {
          return { platform: 'GitHub', category: 'Código', status: 'unknown' as const, profileUrl };
        }
        const d = (await r.json()) as Record<string, unknown>;
        return {
          platform: 'GitHub',
          category: 'Código',
          status: 'found' as const,
          profileUrl: safeHttpsUrl(d.html_url) || profileUrl,
          displayName: d.name ? String(d.name) : String(d.login || username),
          bio: d.bio ? stripHtml(d.bio) : null,
          metricsLabel: `${Number(d.public_repos) || 0} repos · ${Number(d.followers) || 0} seguidores`,
          createdAt: d.created_at ? String(d.created_at).slice(0, 10) : null,
        };
      } catch {
        return { platform: 'GitHub', category: 'Código', status: 'unknown' as const, profileUrl };
      }
    })(),
    (async () => {
      const profileUrl = `https://gitlab.com/${encoded}`;
      try {
        const r = await fetchWithTimeout(
          `https://gitlab.com/api/v4/users?username=${encoded}`,
          { headers: { Accept: 'application/json' } },
          6000,
        );
        if (!r.ok) {
          return { platform: 'GitLab', category: 'Código', status: 'unknown' as const, profileUrl };
        }
        const list = (await r.json()) as Array<Record<string, unknown>>;
        if (!Array.isArray(list) || list.length === 0) {
          return { platform: 'GitLab', category: 'Código', status: 'not_found' as const, profileUrl };
        }
        const user = list[0];
        return {
          platform: 'GitLab',
          category: 'Código',
          status: 'found' as const,
          profileUrl: safeHttpsUrl(user.web_url) || profileUrl,
          displayName: user.name ? String(user.name) : String(user.username || username),
          bio: null,
          metricsLabel: user.state ? `Status: ${String(user.state)}` : null,
          createdAt: null,
        };
      } catch {
        return { platform: 'GitLab', category: 'Código', status: 'unknown' as const, profileUrl };
      }
    })(),
    (async () => {
      const profileUrl = `https://dev.to/${encoded}`;
      try {
        const r = await fetchWithTimeout(
          `https://dev.to/api/users/by_username?url=${encoded}`,
          { headers: { Accept: 'application/json' } },
          6000,
        );
        if (r.status === 404) {
          return { platform: 'Dev.to', category: 'Comunidade', status: 'not_found' as const, profileUrl };
        }
        if (!r.ok) {
          return { platform: 'Dev.to', category: 'Comunidade', status: 'unknown' as const, profileUrl };
        }
        const d = (await r.json()) as Record<string, unknown>;
        return {
          platform: 'Dev.to',
          category: 'Comunidade',
          status: 'found' as const,
          profileUrl,
          displayName: d.name ? String(d.name) : String(d.username || username),
          bio: d.summary ? stripHtml(d.summary) : null,
          metricsLabel: d.location ? String(d.location) : null,
          createdAt: d.joined_at ? String(d.joined_at) : null,
        };
      } catch {
        return { platform: 'Dev.to', category: 'Comunidade', status: 'unknown' as const, profileUrl };
      }
    })(),
    (async () => {
      const profileUrl = `https://news.ycombinator.com/user?id=${encoded}`;
      try {
        const r = await fetchWithTimeout(
          `https://hacker-news.firebaseio.com/v0/user/${encoded}.json`,
          { headers: { Accept: 'application/json' } },
          6000,
        );
        if (!r.ok) {
          return { platform: 'Hacker News', category: 'Fórum', status: 'unknown' as const, profileUrl };
        }
        const d = (await r.json()) as Record<string, unknown> | null;
        if (!d || !d.id) {
          return { platform: 'Hacker News', category: 'Fórum', status: 'not_found' as const, profileUrl };
        }
        const createdIso =
          typeof d.created === 'number'
            ? new Date(d.created * 1000).toISOString().slice(0, 10)
            : null;
        return {
          platform: 'Hacker News',
          category: 'Fórum',
          status: 'found' as const,
          profileUrl,
          displayName: String(d.id),
          bio: d.about ? stripHtml(d.about).slice(0, 140) : null,
          metricsLabel: `${Number(d.karma) || 0} karma`,
          createdAt: createdIso,
        };
      } catch {
        return { platform: 'Hacker News', category: 'Fórum', status: 'unknown' as const, profileUrl };
      }
    })(),
    (async () => {
      const profileUrl = `https://keybase.io/${encoded}`;
      try {
        const r = await fetchWithTimeout(
          `https://keybase.io/_/api/1.0/user/lookup.json?username=${encoded}`,
          { headers: { Accept: 'application/json' } },
          6000,
        );
        if (!r.ok) {
          return { platform: 'Keybase', category: 'Identidade', status: 'unknown' as const, profileUrl };
        }
        const d = (await r.json()) as {
          status?: { code?: number };
          them?: { basics?: { username?: string }; profile?: { full_name?: string; bio?: string } };
        };
        if (!d.them || d.status?.code !== 0) {
          return { platform: 'Keybase', category: 'Identidade', status: 'not_found' as const, profileUrl };
        }
        return {
          platform: 'Keybase',
          category: 'Identidade',
          status: 'found' as const,
          profileUrl,
          displayName: d.them.profile?.full_name || d.them.basics?.username || username,
          bio: d.them.profile?.bio ? stripHtml(d.them.profile.bio) : null,
          metricsLabel: 'Chaves públicas verificáveis',
          createdAt: null,
        };
      } catch {
        return { platform: 'Keybase', category: 'Identidade', status: 'unknown' as const, profileUrl };
      }
    })(),
    (async () => {
      const profileUrl = `https://www.reddit.com/user/${encoded}`;
      try {
        const r = await fetchWithTimeout(
          `https://www.reddit.com/user/${encoded}/about.json`,
          { headers: { Accept: 'application/json' } },
          6000,
        );
        if (r.status === 404) {
          return { platform: 'Reddit', category: 'Fórum', status: 'not_found' as const, profileUrl };
        }
        if (!r.ok) {
          return { platform: 'Reddit', category: 'Fórum', status: 'unknown' as const, profileUrl };
        }
        const d = (await r.json()) as {
          data?: { name?: string; total_karma?: number; created_utc?: number; is_suspended?: boolean };
        };
        if (!d.data || d.data.is_suspended) {
          return { platform: 'Reddit', category: 'Fórum', status: 'not_found' as const, profileUrl };
        }
        const createdIso =
          typeof d.data.created_utc === 'number'
            ? new Date(d.data.created_utc * 1000).toISOString().slice(0, 10)
            : null;
        return {
          platform: 'Reddit',
          category: 'Fórum',
          status: 'found' as const,
          profileUrl,
          displayName: d.data.name || username,
          bio: null,
          metricsLabel: `${Number(d.data.total_karma) || 0} karma total`,
          createdAt: createdIso,
        };
      } catch {
        return { platform: 'Reddit', category: 'Fórum', status: 'unknown' as const, profileUrl };
      }
    })(),
  ];

  const results = await Promise.all(checks);
  const foundCount = results.filter((r) => r.status === 'found').length;

  return {
    username,
    checkedAt: new Date().toISOString(),
    foundCount,
    checkedCount: results.length,
    results,
  };
}

// 6. Username OSINT Check across curated public developer/community APIs
app.get('/api/username-check', requireBearerAuth, async (req: Request, res: Response) => {
  const raw = typeof req.query.username === 'string' ? req.query.username : '';
  try {
    const result = await performUsernameCheck(raw);
    res.json(result);
  } catch (err) {
    if (err instanceof RouteError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Error in /api/username-check:', err);
    res.status(502).json({ error: 'Erro ao consultar perfis públicos.' });
  }
});

// 7. Unified Auto-Search Report Aggregator (URL, domain, email, IP, username)
app.get('/api/auto-search', requireBearerAuth, async (req: Request, res: Response) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!rawQuery || rawQuery.length > 300) {
    res.status(400).json({ error: 'Informe um termo válido para consulta (e-mail, URL, domínio, IP ou username).' });
    return;
  }

  try {
    // 1. Email
    if (EMAIL_RE.test(rawQuery.toLowerCase())) {
      const email = rawQuery.toLowerCase();
      const domainPart = email.split('@')[1] || '';
      const localPart = email.split('@')[0]?.replace(/[^a-zA-Z0-9._-]/g, '') || '';

      const [emailCheck, domainRecon, usernameCheck] = await Promise.all([
        performEmailCheck(email),
        DOMAIN_RE.test(domainPart) && !isDisallowedDomain(domainPart)
          ? performDomainRecon(domainPart).catch(() => null)
          : Promise.resolve(null),
        USERNAME_RE.test(localPart)
          ? performUsernameCheck(localPart).catch(() => null)
          : Promise.resolve(null),
      ]);

      const candidateIps = Array.from(
        new Set([
          ...(domainRecon?.dns.a.map((r) => r.value) || []),
          ...(domainRecon?.dns.aaaa.map((r) => r.value) || []),
        ]),
      )
        .filter((ip) => net.isIP(ip) !== 0 && !isPrivateOrReservedIp(ip))
        .slice(0, 3);

      const ipResults = await Promise.all(
        candidateIps.map((ip) => performIpIntel(ip).catch(() => null)),
      );

      res.json({
        query: rawQuery,
        resolvedTarget: email,
        kind: 'email' as const,
        checkedAt: new Date().toISOString(),
        emailCheck,
        domainRecon,
        ipRecords: ipResults.filter((x): x is NonNullable<typeof x> => x !== null),
        usernameCheck,
      });
      return;
    }

    // 2. IPv4 / IPv6
    if (net.isIP(rawQuery) !== 0) {
      const ipIntel = await performIpIntel(rawQuery);
      const ptrCandidate = ipIntel.reverseDns[0] || ipIntel.domain || '';
      const cleanedPtr = ptrCandidate ? cleanDomainInput(ptrCandidate) : '';
      const domainRecon =
        cleanedPtr && DOMAIN_RE.test(cleanedPtr) && !isDisallowedDomain(cleanedPtr)
          ? await performDomainRecon(cleanedPtr).catch(() => null)
          : null;

      res.json({
        query: rawQuery,
        resolvedTarget: ipIntel.ip,
        kind: 'ip' as const,
        checkedAt: new Date().toISOString(),
        emailCheck: null,
        domainRecon,
        ipRecords: [ipIntel],
        usernameCheck: null,
      });
      return;
    }

    // 3. URL or Domain
    const cleanedHost = cleanDomainInput(rawQuery);
    if (cleanedHost && DOMAIN_RE.test(cleanedHost)) {
      if (isDisallowedDomain(cleanedHost) || net.isIP(cleanedHost)) {
        res.status(400).json({ error: 'Domínio interno ou reservado não pode ser consultado.' });
        return;
      }

      const domainRecon = await performDomainRecon(cleanedHost);
      const brandHandle = domainRecon.domain.split('.')[0] || '';

      const candidateIps = Array.from(
        new Set([
          ...domainRecon.dns.a.map((r) => r.value),
          ...domainRecon.dns.aaaa.map((r) => r.value),
        ]),
      )
        .filter((ip) => net.isIP(ip) !== 0 && !isPrivateOrReservedIp(ip))
        .slice(0, 4);

      const [ipResults, usernameCheck] = await Promise.all([
        Promise.all(candidateIps.map((ip) => performIpIntel(ip).catch(() => null))),
        USERNAME_RE.test(brandHandle)
          ? performUsernameCheck(brandHandle).catch(() => null)
          : Promise.resolve(null),
      ]);

      res.json({
        query: rawQuery,
        resolvedTarget: domainRecon.domain,
        kind: 'domain' as const,
        checkedAt: new Date().toISOString(),
        emailCheck: null,
        domainRecon,
        ipRecords: ipResults.filter((x): x is NonNullable<typeof x> => x !== null),
        usernameCheck,
      });
      return;
    }

    // 4. Username
    const cleanedUser = rawQuery.replace(/^@/, '');
    if (USERNAME_RE.test(cleanedUser)) {
      const usernameCheck = await performUsernameCheck(cleanedUser);
      res.json({
        query: rawQuery,
        resolvedTarget: usernameCheck.username,
        kind: 'username' as const,
        checkedAt: new Date().toISOString(),
        emailCheck: null,
        domainRecon: null,
        ipRecords: [],
        usernameCheck,
      });
      return;
    }

    res.status(400).json({
      error: 'Formato não reconhecido. Digite uma URL, domínio, e-mail, IP público ou username.',
    });
  } catch (err) {
    if (err instanceof RouteError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Error in /api/auto-search:', err);
    res.status(502).json({ error: 'Erro ao processar a busca automática.' });
  }
});

app.get('/api/user/data', requireBearerAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.authUser!.id;
  const watchlistRows = await dbQuery<Record<string, unknown>>(
    'SELECT id, type, value, last_summary, last_status, added_at, updated_at FROM watchlist WHERE user_id = ? ORDER BY added_at DESC LIMIT 100',
    [uid],
  );

  const historyRows = await dbQuery<Record<string, unknown>>(
    'SELECT id, type, value, summary, status, created_at FROM history WHERE user_id = ? ORDER BY created_at DESC LIMIT 40',
    [uid],
  );

  res.json({
    watchlist: watchlistRows.map((r) => ({
      id: String(r.id),
      type: String(r.type),
      value: String(r.value),
      lastSummary: r.last_summary ? String(r.last_summary) : undefined,
      lastStatus: r.last_status ? String(r.last_status) : undefined,
      addedAt: String(r.added_at),
      lastCheckedAt: String(r.updated_at),
    })),
    history: historyRows.map((r) => ({
      id: String(r.id),
      type: String(r.type),
      value: String(r.value),
      summary: String(r.summary),
      status: String(r.status),
      timestamp: String(r.created_at),
    })),
  });
});

app.post('/api/user/watchlist', requireBearerAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.authUser!.id;
  const type = typeof req.body?.type === 'string' ? req.body.type : '';
  const value = typeof req.body?.value === 'string' ? req.body.value.trim().slice(0, 254) : '';
  const lastSummary =
    typeof req.body?.lastSummary === 'string' ? req.body.lastSummary.slice(0, 200) : null;
  const lastStatus =
    typeof req.body?.lastStatus === 'string' && ALLOWED_STATUSES.has(req.body.lastStatus)
      ? req.body.lastStatus
      : null;

  if (!ALLOWED_ASSET_TYPES.has(type) || !value) {
    res.status(400).json({ error: 'Dados de ativo inválidos.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const existing = await dbGet<{ id: string; added_at: string }>(
    'SELECT id, added_at FROM watchlist WHERE user_id = ? AND type = ? AND lower(value) = lower(?)',
    [uid, type, value],
  );

  if (existing) {
    await dbRun(
      'UPDATE watchlist SET last_summary = COALESCE(?, last_summary), last_status = COALESCE(?, last_status), updated_at = ? WHERE id = ? AND user_id = ?',
      [lastSummary, lastStatus, nowIso, existing.id, uid],
    );
    res.json({
      id: existing.id,
      type,
      value,
      lastSummary: lastSummary ?? undefined,
      lastStatus: lastStatus ?? undefined,
      addedAt: existing.added_at,
      lastCheckedAt: nowIso,
    });
    return;
  }

  const id = `wl_${crypto.randomBytes(10).toString('hex')}`;
  await dbRun(
    'INSERT INTO watchlist (id, user_id, type, value, last_summary, last_status, added_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, uid, type, value, lastSummary, lastStatus, nowIso, nowIso],
  );

  res.status(201).json({
    id,
    type,
    value,
    lastSummary: lastSummary ?? undefined,
    lastStatus: lastStatus ?? undefined,
    addedAt: nowIso,
    lastCheckedAt: nowIso,
  });
});

app.delete('/api/user/watchlist/:id', requireBearerAuth, async (req: AuthRequest, res: Response) => {
  const id = String(req.params.id || '');
  await dbRun('DELETE FROM watchlist WHERE id = ? AND user_id = ?', [id, req.authUser!.id]);
  res.json({ ok: true });
});

app.post('/api/user/history', requireBearerAuth, async (req: AuthRequest, res: Response) => {
  const uid = req.authUser!.id;
  const type = typeof req.body?.type === 'string' ? req.body.type : '';
  const value = typeof req.body?.value === 'string' ? req.body.value.trim().slice(0, 254) : '';
  const summary =
    typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 240) : '';
  const status =
    typeof req.body?.status === 'string' && ALLOWED_STATUSES.has(req.body.status)
      ? req.body.status
      : 'info';

  if (!ALLOWED_ASSET_TYPES.has(type) || !value || !summary) {
    res.status(400).json({ error: 'Entrada de histórico inválida.' });
    return;
  }

  const id = `hi_${crypto.randomBytes(10).toString('hex')}`;
  const nowIso = new Date().toISOString();
  await dbRun(
    'INSERT INTO history (id, user_id, type, value, summary, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, uid, type, value, summary, status, nowIso],
  );

  // Keep latest 40 history entries per user
  await dbRun(
    `DELETE FROM history WHERE user_id = ? AND id NOT IN (
      SELECT id FROM (SELECT id FROM history WHERE user_id = ? ORDER BY created_at DESC LIMIT 40) AS recent
    )`,
    [uid, uid],
  );

  res.status(201).json({ id, type, value, summary, status, timestamp: nowIso });
});

app.delete('/api/user/history', requireBearerAuth, async (req: AuthRequest, res: Response) => {
  await dbRun('DELETE FROM history WHERE user_id = ?', [req.authUser!.id]);
  res.json({ ok: true });
});

// Unauthenticated readiness endpoint used by the hosting platform.
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Serve compiled static production build from dist
async function startServer(): Promise<void> {
  const distDir = process.env.DIST_DIR
    ? path.resolve(process.env.DIST_DIR)
    : path.resolve(__dirname, 'dist');
  const indexPath = path.join(distDir, 'index.html');

  await initDatabase();
  await initializeAuth();

  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Rota não encontrada.' });
        return;
      }
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
        return;
      }
      res.status(503).send('Build de produção não encontrado. Execute "npm run build".');
    });
  } else {
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Rota não encontrada.' });
        return;
      }
      res.status(503).send('Pasta dist não encontrada. Execute "npm run build".');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VigiaOSINT server listening on port ${PORT} (serving dist)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
