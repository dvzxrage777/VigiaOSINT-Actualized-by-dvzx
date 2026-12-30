export type ThemeId = 'oathnet' | 'obsidian' | 'cobalt' | 'light';

export type NavSection =
  | 'overview'
  | 'report'
  | 'catalog'
  | 'email'
  | 'password'
  | 'domain'
  | 'ip'
  | 'username'
  | 'watchlist'
  | 'profile'
  | 'api';

export interface BreachRecord {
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

export interface YearlyTrendPoint {
  year: string;
  breaches: number;
  accounts: number;
}

export interface DataClassStat {
  key: string;
  count: number;
}

export interface CatalogStats {
  totalBreaches: number;
  verifiedBreaches: number;
  sensitiveBreaches: number;
  totalExposedAccounts: number;
  breachesLast12Months: number;
  latestBreachDate: string;
  yearlyTrend: YearlyTrendPoint[];
  topDataClasses: DataClassStat[];
}

export interface BreachesResponse {
  breaches: BreachRecord[];
  stats: CatalogStats;
  lastUpdated: string;
  source: string;
}

export interface EmailBreachMatch {
  name: string;
  title: string;
  domain: string | null;
  breachDate: string | null;
  pwnCount: number | null;
  description: string | null;
  dataClasses: string[];
  isVerified: boolean | null;
  isSensitive: boolean | null;
  source: 'hibp-enriched' | 'xposedornot';
  industry?: string | null;
  riskLevel?: string | null;
}

export interface EmailCheckResponse {
  email: string;
  domain: string;
  status: 'exposed' | 'clean' | 'unavailable';
  message?: string;
  checkedAt: string;
  source: string;
  breachCount: number;
  breaches: EmailBreachMatch[];
  exposedDataTypes: string[];
  riskScore: {
    label: string;
    score: number | null;
  } | null;
  mxRecords: { exchange: string; priority: number }[];
  hasMailServer: boolean;
  pasteCount: number;
}

export interface PasswordRangeResponse {
  prefix: string;
  suffixes: Array<{ suffix: string; count: number }>;
  checkedAt: string;
  source: string;
}

export interface DnsRecord {
  type: string;
  value: string;
  ttl: number;
}

export interface DomainReconResponse {
  domain: string;
  checkedAt: string;
  dns: {
    a: DnsRecord[];
    aaaa: DnsRecord[];
    mx: Array<{ exchange: string; priority: number; ttl: number }>;
    ns: DnsRecord[];
    txt: DnsRecord[];
    dmarc: DnsRecord[];
  };
  emailSecurity: {
    hasSpf: boolean;
    spfRecord: string | null;
    hasDmarc: boolean;
    dmarcPolicy: string | null;
    dmarcRecord: string | null;
    mxCount: number;
  };
  rdap: {
    available: boolean;
    registrar: string | null;
    status: string[];
    registeredAt: string | null;
    expiresAt: string | null;
    updatedAt: string | null;
    nameservers: string[];
  };
  subdomains: string[];
  subdomainsSourceAvailable: boolean;
  breaches: BreachRecord[];
}

export interface IpIntelResponse {
  ip: string;
  checkedAt: string;
  version: number;
  country: string | null;
  countryCode: string | null;
  region: string | null;
  city: string | null;
  postal: string | null;
  latitude: number | null;
  longitude: number | null;
  timezone: string | null;
  asn: number | null;
  org: string | null;
  isp: string | null;
  domain: string | null;
  reverseDns: string[];
  isEu: boolean;
  flagEmoji: string | null;
}

export interface UsernamePlatformResult {
  platform: string;
  category: string;
  status: 'found' | 'not_found' | 'unknown';
  profileUrl: string;
  displayName?: string | null;
  bio?: string | null;
  metricsLabel?: string | null;
  createdAt?: string | null;
}

export interface UsernameCheckResponse {
  username: string;
  checkedAt: string;
  foundCount: number;
  checkedCount: number;
  results: UsernamePlatformResult[];
}

export interface WatchlistItem {
  id: string;
  type: 'email' | 'domain' | 'username' | 'ip';
  value: string;
  label?: string;
  addedAt: string;
  lastCheckedAt?: string;
  lastSummary?: string;
  lastStatus?: 'clean' | 'exposed' | 'info' | 'warning';
}

export interface SearchHistoryItem {
  id: string;
  type: 'email' | 'domain' | 'username' | 'ip';
  value: string;
  timestamp: string;
  summary: string;
  status: 'clean' | 'exposed' | 'info' | 'warning';
}

export interface AutoSearchResponse {
  query: string;
  resolvedTarget: string;
  kind: 'domain' | 'email' | 'ip' | 'username';
  checkedAt: string;
  emailCheck: EmailCheckResponse | null;
  domainRecon: DomainReconResponse | null;
  ipRecords: IpIntelResponse[];
  usernameCheck: UsernameCheckResponse | null;
}
