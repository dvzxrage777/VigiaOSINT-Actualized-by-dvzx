import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { authFetch } from '../utils/authFetch';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bell,
  BellRing,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Info,
  KeyRound,
  Laptop,
  Layers,
  Mail,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AutoSearchResponse,
  BreachRecord,
  EmailBreachMatch,
  SearchHistoryItem,
} from '../types';
import {
  csvEscape,
  downloadFile,
  formatCompactPt,
  formatDatePt,
  formatDateTimePt,
  formatNumberPt,
  safeExternalHref,
  translateDataClass,
} from '../utils/format';
import {
  PixelBreachIcon,
  PixelPhonebookIcon,
  PixelStealerIcon,
} from './PixelReportIcons';

interface SearchReportViewProps {
  initialQuery?: string;
  onConsumeInitialQuery?: () => void;
  onAutoSearch: (rawQuery: string) => void;
  history: SearchHistoryItem[];
  onClearHistory: () => void;
  onRemoveHistoryItem?: (id: string) => void;
  onRecordHistory: (entry: Omit<SearchHistoryItem, 'id' | 'timestamp'>) => void;
  onToggleWatchlist: (
    type: 'email' | 'domain' | 'username' | 'ip',
    value: string,
    summary?: string,
    status?: 'clean' | 'exposed' | 'info' | 'warning',
  ) => void;
  isWatched: (type: 'email' | 'domain' | 'username' | 'ip', value: string) => boolean;
  onSelectBreach: (breach: BreachRecord) => void;
  onInvestigateTool: (type: 'email' | 'domain' | 'ip' | 'username', value: string) => void;
}

type RiskLevel = 'high' | 'medium' | 'low';

interface PhonebookHostRow {
  host: string;
  category: string;
  risk: RiskLevel;
  priority: boolean;
  dnsResolved: boolean;
  sourceLabel: string;
}

const HIGH_RISK_RE = /(?:^|\.)(admin|painel|panel|auth|login|signin|sso|oauth|vpn|rdp|ssh|db|sql|postgres|mysql|internal|intranet|console|portal|cpanel|webmail|kibana|grafana|jenkins|gitlab)(?:\.|$)/i;
const MED_RISK_RE = /(?:^|\.)(api|dev|staging|stage|homolog|hml|test|sandbox|beta|checkout|pay|billing|erp|crm|shop|loja|app|mail|smtp|imap|mx)(?:\.|$)/i;

function classifyHostname(host: string, apexDomain: string, liveHosts: Set<string>): PhonebookHostRow {
  const lower = host.toLowerCase();
  const isHigh = HIGH_RISK_RE.test(lower);
  const isMed = !isHigh && MED_RISK_RE.test(lower);
  const risk: RiskLevel = isHigh ? 'high' : isMed ? 'medium' : 'low';
  const priority = isHigh || lower === apexDomain.toLowerCase() || lower.startsWith('api.');

  let category = 'Subdomínio';
  if (lower === apexDomain.toLowerCase()) category = 'Domínio raiz';
  else if (/(admin|painel|panel|console|portal)/i.test(lower)) category = 'Painel / Admin';
  else if (/(auth|login|signin|sso|oauth)/i.test(lower)) category = 'Autenticação';
  else if (/(api|graphql|gateway)/i.test(lower)) category = 'API / Serviço';
  else if (/(dev|staging|stage|homolog|hml|test|sandbox|beta)/i.test(lower)) category = 'Homologação / Dev';
  else if (/(mail|smtp|imap|webmail|mx)/i.test(lower)) category = 'E-mail';
  else if (/(loja|shop|store|checkout|app)/i.test(lower)) category = 'Aplicação / Loja';

  return {
    host,
    category,
    risk,
    priority,
    dnsResolved: liveHosts.has(lower),
    sourceLabel: 'crt.sh CT',
  };
}

function toBreachRecord(match: EmailBreachMatch): BreachRecord {
  return {
    name: match.name,
    title: match.title,
    domain: match.domain || '',
    breachDate: match.breachDate || '',
    addedDate: match.breachDate || '',
    modifiedDate: match.breachDate || '',
    pwnCount: match.pwnCount ?? 0,
    description: match.description || '',
    dataClasses: match.dataClasses || [],
    isVerified: Boolean(match.isVerified),
    isFabricated: false,
    isSensitive: Boolean(match.isSensitive),
    isRetired: false,
    isSpamList: false,
    isMalware: false,
    isStealerLog: false,
    logoPath: '',
  };
}

interface StealerLogTestEntry {
  id: string;
  url: string;
  email: string;
  password: string;
  stealer: string;
  deviceId: string;
  country: string;
  capturedAt: string;
}

function buildSampleStealerLogs(
  resolvedTarget: string,
  kind: AutoSearchResponse['kind'],
  subdomains: string[],
): StealerLogTestEntry[] {
  const baseHost =
    kind === 'email' && resolvedTarget.includes('@')
      ? resolvedTarget.split('@')[1] || 'exemplo.com.br'
      : kind === 'username'
        ? `${resolvedTarget}.com`
        : resolvedTarget;

  const cleanHost = baseHost.replace(/^https?:\/\//i, '').split('/')[0] || 'exemplo.com.br';
  const pickedSubA = subdomains.find((s) => /(painel|admin|app|portal|loja)/i.test(s)) || `painel.${cleanHost}`;
  const pickedSubB = subdomains.find((s) => /(api|auth|login|mail|webmail)/i.test(s)) || `app.${cleanHost}`;

  const primaryEmail =
    kind === 'email' && resolvedTarget.includes('@')
      ? resolvedTarget
      : 'joao.silva.teste@gmail.com';

  return [
    {
      id: 'stl-1',
      url: `https://${cleanHost}/login`,
      email: primaryEmail,
      password: 'Teste@2025!Demo',
      stealer: 'LummaC2',
      deviceId: 'DESKTOP-TESTE01',
      country: 'BR',
      capturedAt: '2026-02-14',
    },
    {
      id: 'stl-2',
      url: `https://${pickedSubA}/auth`,
      email: 'financeiro.demo@gmail.com',
      password: 'Vigia#Teste99',
      stealer: 'RedLine',
      deviceId: 'WIN11-LAB04',
      country: 'BR',
      capturedAt: '2026-01-29',
    },
    {
      id: 'stl-3',
      url: `https://${pickedSubB}/signin`,
      email: 'marcos.oliveira.lab@gmail.com',
      password: 'Exemplo$404Lab',
      stealer: 'Vidar',
      deviceId: 'NOTE-QA02',
      country: 'BR',
      capturedAt: '2025-12-18',
    },
    {
      id: 'stl-4',
      url: `https://${cleanHost}/minha-conta`,
      email: 'ana.paula.teste@gmail.com',
      password: 'SenhaTeste!123',
      stealer: 'Raccoon',
      deviceId: 'DESKTOP-TESTE01',
      country: 'BR',
      capturedAt: '2025-11-06',
    },
    {
      id: 'stl-5',
      url: `https://${pickedSubA}/admin`,
      email: `suporte.teste@${cleanHost}`,
      password: 'DemoAdmin#77',
      stealer: 'LummaC2',
      deviceId: 'WORK-DEV07',
      country: 'BR',
      capturedAt: '2025-10-21',
    },
    {
      id: 'stl-6',
      url: `https://${cleanHost}/checkout`,
      email: 'carlos.edu.teste@gmail.com',
      password: 'Ficticia@2026',
      stealer: 'RedLine',
      deviceId: 'PC-TESTE09',
      country: 'BR',
      capturedAt: '2025-09-12',
    },
    {
      id: 'stl-7',
      url: `https://${pickedSubB}/portal`,
      email: 'vendas.exemplo@gmail.com',
      password: 'PreviewKey$88',
      stealer: 'Stealc',
      deviceId: 'WIN11-LAB04',
      country: 'BR',
      capturedAt: '2025-08-03',
    },
  ];
}

export function SearchReportView({
  initialQuery,
  onConsumeInitialQuery,
  onAutoSearch,
  history,
  onClearHistory,
  onRemoveHistoryItem,
  onRecordHistory,
  onToggleWatchlist,
  isWatched,
  onSelectBreach,
  onInvestigateTool,
}: SearchReportViewProps) {
  const [inputValue, setInputValue] = useState(initialQuery || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AutoSearchResponse | null>(null);

  // Sidebar & section navigation state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [enrichmentFilter, setEnrichmentFilter] = useState('');
  const [showTopBtn, setShowTopBtn] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Collapsible sections (OathNet style)
  const [breachesOpen, setBreachesOpen] = useState(true);
  const [stealerOpen, setStealerOpen] = useState(true);
  const [phonebookOpen, setPhonebookOpen] = useState(true);

  // Breaches UI state
  const [breachFilter, setBreachFilter] = useState('');
  const [expandedBreaches, setExpandedBreaches] = useState<Record<string, boolean>>({});
  const [breachPage, setBreachPage] = useState(1);
  const [breachRowsPerPage, setBreachRowsPerPage] = useState(10);

  // Stealer Logs UI state
  const [stealerFilter, setStealerFilter] = useState('');
  const [stealerSort, setStealerSort] = useState<'newest' | 'oldest'>('newest');
  const [stealerPage, setStealerPage] = useState(1);
  const [stealerRowsPerPage, setStealerRowsPerPage] = useState(10);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [revealAllPasswords, setRevealAllPasswords] = useState(false);

  // Phonebook UI state
  const [phonebookTab, setPhonebookTab] = useState<'hosts' | 'dns' | 'mx' | 'ip_rdap'>('hosts');
  const [hostSearch, setHostSearch] = useState('');
  const [hostRiskFilter, setHostRiskFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [hostSort, setHostSort] = useState<'risk' | 'alpha'>('risk');
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [hostPage, setHostPage] = useState(1);
  const [hostRowsPerPage, setHostRowsPerPage] = useState(20);

  const onRecordHistoryRef = useRef(onRecordHistory);
  onRecordHistoryRef.current = onRecordHistory;
  const onConsumeInitialQueryRef = useRef(onConsumeInitialQuery);
  onConsumeInitialQueryRef.current = onConsumeInitialQuery;

  const runSearch = useCallback(async (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    setInputValue(cleaned);
    setLoading(true);
    setError(null);
    setBreachPage(1);
    setStealerPage(1);
    setHostPage(1);
    setExpandedBreaches({});
    setRevealedPasswords({});
    setRevealAllPasswords(false);
    setExportMenuOpen(false);

    try {
      const res = await authFetch(`/api/auto-search?q=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível concluir a busca automática.');
        return;
      }
      const parsed = data as AutoSearchResponse;
      setReport(parsed);

      const domainBreaches = parsed.domainRecon?.breaches.length ?? 0;
      const emailBreaches = parsed.emailCheck?.breachCount ?? 0;
      const hostCount = parsed.domainRecon?.subdomains.length ?? 0;
      const ipCount = parsed.ipRecords.length;
      const profileCount = parsed.usernameCheck?.foundCount ?? 0;

      let summary = '';
      let status: 'clean' | 'exposed' | 'info' | 'warning' = 'info';

      if (parsed.kind === 'email') {
        summary =
          emailBreaches > 0
            ? `${emailBreaches} vazamento(s) identificado(s)`
            : 'Nenhum vazamento público';
        status = emailBreaches > 0 ? 'exposed' : 'clean';
      } else if (parsed.kind === 'domain') {
        summary = `${hostCount} host(s) · ${ipCount} IP(s) · ${domainBreaches} base(s)`;
        status = domainBreaches > 0 ? 'warning' : 'info';
      } else if (parsed.kind === 'ip') {
        const primaryIp = parsed.ipRecords[0];
        summary = primaryIp
          ? [primaryIp.countryCode, primaryIp.org].filter(Boolean).join(' · ') || 'IP analisado'
          : 'IP analisado';
        status = 'info';
      } else {
        summary = `${profileCount} perfil(is) público(s) encontrado(s)`;
        status = profileCount > 0 ? 'info' : 'clean';
      }

      onRecordHistoryRef.current({
        type: parsed.kind,
        value: parsed.resolvedTarget,
        summary,
        status,
      });
    } catch {
      setError('Erro de conexão ao executar a busca automática.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialQuery) {
      void runSearch(initialQuery);
      onConsumeInitialQueryRef.current?.();
    }
  }, [initialQuery, runSearch]);

  useEffect(() => {
    const onScroll = () => setShowTopBtn(window.scrollY > 360);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard?.writeText(value);
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = value;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        // Ignore clipboard denial in restricted contexts
      }
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = inputValue.trim();
    if (!cleaned) return;
    onAutoSearch(cleaned);
  };

  const scrollToSection = (id: string) => {
    if (id === 'sec-breaches') setBreachesOpen(true);
    if (id === 'sec-stealer') setStealerOpen(true);
    if (id === 'sec-phonebook') setPhonebookOpen(true);
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  // Unified normalized breaches across domain & email responses
  const unifiedBreaches = useMemo<BreachRecord[]>(() => {
    if (!report) return [];
    const list: BreachRecord[] = [];
    const seen = new Set<string>();
    for (const b of report.domainRecon?.breaches ?? []) {
      const key = b.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(b);
      }
    }
    for (const eb of report.emailCheck?.breaches ?? []) {
      const key = eb.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(toBreachRecord(eb));
      }
    }
    return list;
  }, [report]);

  const filteredBreaches = useMemo(() => {
    const term = breachFilter.trim().toLowerCase();
    if (!term) return unifiedBreaches;
    return unifiedBreaches.filter(
      (b) =>
        b.title.toLowerCase().includes(term) ||
        b.domain.toLowerCase().includes(term) ||
        b.dataClasses.some((c) => translateDataClass(c).toLowerCase().includes(term)),
    );
  }, [unifiedBreaches, breachFilter]);

  const breachTotalPages = Math.max(1, Math.ceil(filteredBreaches.length / breachRowsPerPage));
  const pagedBreaches = filteredBreaches.slice(
    (breachPage - 1) * breachRowsPerPage,
    breachPage * breachRowsPerPage,
  );

  // Unified DNS rows
  const dnsRows = useMemo(() => {
    if (!report?.domainRecon) return [];
    const { dns } = report.domainRecon;
    return [
      ...dns.a.map((r) => ({ type: 'A', value: r.value, ttl: r.ttl })),
      ...dns.aaaa.map((r) => ({ type: 'AAAA', value: r.value, ttl: r.ttl })),
      ...dns.mx.map((r) => ({ type: 'MX', value: `${r.priority} ${r.exchange}`, ttl: r.ttl })),
      ...dns.ns.map((r) => ({ type: 'NS', value: r.value, ttl: r.ttl })),
      ...dns.txt.map((r) => ({ type: 'TXT', value: r.value, ttl: r.ttl })),
      ...dns.dmarc.map((r) => ({ type: 'DMARC', value: r.value, ttl: r.ttl })),
    ];
  }, [report]);

  // Unified Phonebook hosts
  const phonebookRows = useMemo<PhonebookHostRow[]>(() => {
    if (!report?.domainRecon) return [];
    const dr = report.domainRecon;
    const liveHosts = new Set<string>();
    if (dr.dns.a.length > 0 || dr.dns.aaaa.length > 0) {
      liveHosts.add(dr.domain.toLowerCase());
    }
    const rawHosts = Array.from(
      new Set([dr.domain, ...dr.subdomains].map((h) => h.trim().toLowerCase()).filter(Boolean)),
    );
    return rawHosts.map((h) => classifyHostname(h, dr.domain, liveHosts));
  }, [report]);

  const filteredPhonebookRows = useMemo(() => {
    const term = hostSearch.trim().toLowerCase();
    const filtered = phonebookRows.filter((row) => {
      if (priorityOnly && !row.priority) return false;
      if (hostRiskFilter !== 'all' && row.risk !== hostRiskFilter) return false;
      if (term && !row.host.toLowerCase().includes(term) && !row.category.toLowerCase().includes(term)) {
        return false;
      }
      return true;
    });

    const riskWeight: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 };
    return [...filtered].sort((a, b) => {
      if (hostSort === 'risk') {
        const diff = riskWeight[a.risk] - riskWeight[b.risk];
        if (diff !== 0) return diff;
      }
      return a.host.localeCompare(b.host);
    });
  }, [phonebookRows, hostSearch, priorityOnly, hostRiskFilter, hostSort]);

  const hostTotalPages = Math.max(1, Math.ceil(filteredPhonebookRows.length / hostRowsPerPage));
  const pagedHosts = filteredPhonebookRows.slice(
    (hostPage - 1) * hostRowsPerPage,
    hostPage * hostRowsPerPage,
  );

  // Enrichment sidebar items
  const foundProfiles = useMemo(
    () => (report?.usernameCheck?.results ?? []).filter((r) => r.status === 'found'),
    [report],
  );

  const filteredProfiles = useMemo(() => {
    const term = enrichmentFilter.trim().toLowerCase();
    if (!term) return foundProfiles;
    return foundProfiles.filter(
      (p) =>
        p.platform.toLowerCase().includes(term) ||
        (p.displayName || '').toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term),
    );
  }, [foundProfiles, enrichmentFilter]);

  const filteredIps = useMemo(() => {
    const list = report?.ipRecords ?? [];
    const term = enrichmentFilter.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      (ip) =>
        ip.ip.toLowerCase().includes(term) ||
        (ip.org || '').toLowerCase().includes(term) ||
        (ip.city || '').toLowerCase().includes(term) ||
        (ip.country || '').toLowerCase().includes(term),
    );
  }, [report, enrichmentFilter]);

  // Sample Stealer Logs for previewing the OathNet-style credentials section per URL/domain
  const stealerLogs = useMemo<StealerLogTestEntry[]>(() => {
    if (!report) return [];
    return buildSampleStealerLogs(
      report.resolvedTarget,
      report.kind,
      report.domainRecon?.subdomains ?? [],
    );
  }, [report]);

  const stealerDeviceCount = useMemo(
    () => new Set(stealerLogs.map((s) => s.deviceId)).size,
    [stealerLogs],
  );

  const filteredStealerLogs = useMemo(() => {
    const term = stealerFilter.trim().toLowerCase();
    const list = !term
      ? stealerLogs
      : stealerLogs.filter(
          (item) =>
            item.email.toLowerCase().includes(term) ||
            item.url.toLowerCase().includes(term) ||
            item.stealer.toLowerCase().includes(term) ||
            item.deviceId.toLowerCase().includes(term),
        );

    return [...list].sort((a, b) => {
      const diff = new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime();
      return stealerSort === 'newest' ? -diff : diff;
    });
  }, [stealerLogs, stealerFilter, stealerSort]);

  const stealerTotalPages = Math.max(1, Math.ceil(filteredStealerLogs.length / stealerRowsPerPage));
  const pagedStealerLogs = filteredStealerLogs.slice(
    (stealerPage - 1) * stealerRowsPerPage,
    stealerPage * stealerRowsPerPage,
  );

  // Metrics for header & Summary
  const totalExposedAccounts = unifiedBreaches.reduce((acc, b) => acc + (b.pwnCount || 0), 0);
  const totalFindings =
    unifiedBreaches.length +
    stealerLogs.length +
    (report?.ipRecords.length ?? 0) +
    dnsRows.length +
    phonebookRows.length +
    foundProfiles.length;

  const sourcesUsedCount = useMemo(() => {
    if (!report) return 0;
    let count = 0;
    if (report.emailCheck) count += 2; // HIBP + XposedOrNot
    if (report.domainRecon) count += 3; // DoH + RDAP + crt.sh
    if (report.ipRecords.length > 0) count += 1; // ipwho.is
    if (report.usernameCheck) count += 1; // Public profiles
    return Math.max(1, count);
  }, [report]);

  const watched = report ? isWatched(report.kind, report.resolvedTarget) : false;

  const exportFullJson = () => {
    if (!report) return;
    downloadFile(
      JSON.stringify(report, null, 2),
      `vigiaosint-relatorio-${report.resolvedTarget}.json`,
      'application/json;charset=utf-8',
    );
    setExportMenuOpen(false);
  };

  const exportHostsCsv = () => {
    if (!report) return;
    const header = ['Host', 'Categoria', 'Risco', 'Prioridade', 'DNS Ativo', 'Fonte'];
    const lines = phonebookRows.map((row) =>
      [
        row.host,
        row.category,
        row.risk === 'high' ? 'alto' : row.risk === 'medium' ? 'medio' : 'baixo',
        row.priority ? 'sim' : 'nao',
        row.dnsResolved ? 'sim' : 'nao',
        row.sourceLabel,
      ]
        .map(csvEscape)
        .join(','),
    );
    downloadFile(
      [header.join(','), ...lines].join('\n'),
      `vigiaosint-hosts-${report.resolvedTarget}.csv`,
      'text/csv;charset=utf-8',
    );
    setExportMenuOpen(false);
  };

  const exportBreachesJson = () => {
    if (!report) return;
    downloadFile(
      JSON.stringify(unifiedBreaches, null, 2),
      `vigiaosint-vazamentos-${report.resolvedTarget}.json`,
      'application/json;charset=utf-8',
    );
  };

  const recentHistory = history.slice(0, 5);

  return (
    <div className="max-w-[1340px] mx-auto px-4 sm:px-6 lg:px-8 pt-3 pb-16 space-y-6">
      {/* 1. FLOATING SEARCH CAPSULE + REAL HISTORY STRIP (Matching OathNet Screenshot #3) */}
      <div className="max-w-3xl mx-auto rounded-2xl theme-omnibox-ring overflow-hidden">
        <form onSubmit={handleSubmit} className="flex items-center gap-2 p-2 sm:p-2.5">
          <div
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border theme-border text-xs font-medium shrink-0"
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent-lavender)' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Automático</span>
          </div>

          <div className="relative flex-1 min-w-0 flex items-center">
            <Search className="w-4 h-4 theme-muted ml-2.5 shrink-0 pointer-events-none" />
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Pesquise URL, domínio, e-mail, IP ou username..."
              aria-label="Pesquisar no modo automático"
              className="w-full px-3 py-2 text-sm font-mono bg-transparent focus:outline-none placeholder:font-sans"
              style={{ color: 'var(--text-primary)' }}
            />
            {inputValue && (
              <button
                type="button"
                onClick={() => setInputValue('')}
                aria-label="Limpar campo"
                className="p-1.5 rounded-lg theme-muted hover:opacity-100 opacity-75 transition-opacity shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl theme-btn-solid text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <span>{loading ? 'Buscando...' : 'Buscar'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {recentHistory.length > 0 && (
          <div
            className="px-3.5 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 65%, transparent)',
            }}
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 theme-muted mr-1 shrink-0">
                <Clock className="w-3.5 h-3.5" />
                <span>Histórico</span>
              </span>
              {recentHistory.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border theme-border font-mono text-[11px] max-w-[190px]"
                  style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                >
                  <button
                    type="button"
                    onClick={() => onAutoSearch(item.value)}
                    className="truncate hover:underline"
                  >
                    {item.value}
                  </button>
                  {onRemoveHistoryItem && (
                    <button
                      type="button"
                      onClick={() => onRemoveHistoryItem(item.id)}
                      aria-label={`Remover ${item.value}`}
                      className="theme-muted hover:opacity-100 opacity-70 ml-0.5 shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-400 hover:bg-rose-500/15 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              <span>Limpar tudo</span>
            </button>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 text-sm text-rose-300 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void runSearch(inputValue)}
            className="px-3.5 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-medium shrink-0"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Loading Skeleton matching 2-column OathNet report */}
      {loading && (
        <div className="space-y-6 animate-pulse">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="h-9 w-80 rounded-xl" style={{ backgroundColor: 'var(--bg-surface)' }} />
            <div className="h-9 w-48 rounded-xl" style={{ backgroundColor: 'var(--bg-surface)' }} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div
              className="lg:col-span-4 h-[460px] rounded-2xl border theme-border"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            />
            <div className="lg:col-span-8 space-y-5">
              <div
                className="h-64 rounded-2xl border theme-border"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              />
              <div
                className="h-24 rounded-2xl border theme-border"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              />
              <div
                className="h-72 rounded-2xl border theme-border"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Empty prompt if user navigated directly without a query */}
      {!loading && !report && !error && (
        <div
          className="max-w-2xl mx-auto rounded-2xl border theme-border p-10 text-center space-y-4"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          <Sparkles className="w-8 h-8 mx-auto" style={{ color: 'var(--accent-lavender)' }} />
          <h1 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            Relatório de Busca Automático
          </h1>
          <p className="text-sm theme-muted">
            Digite qualquer URL, domínio, e-mail, endereço IP público ou username acima para gerar
            um dossiê completo em fontes abertas.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {['https://cloudflare.com', 'adobe.com', '1.1.1.1', 'torvalds'].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => onAutoSearch(ex)}
                className="px-3 py-1.5 rounded-lg border theme-border font-mono text-xs hover:border-[var(--border-strong)] transition-colors"
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. REPORT HEADER + 2-COLUMN WORKSPACE (Matching Screenshots #3-#8) */}
      {!loading && report && (
        <>
          {/* Report Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <div className="flex items-center gap-2">
                <h1
                  className="text-xl sm:text-2xl font-bold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Relatório de Busca
                </h1>
                <span
                  title={`Consulta realizada em ${formatDateTimePt(report.checkedAt)}`}
                  className="theme-muted cursor-help"
                >
                  <Info className="w-4 h-4" />
                </span>
              </div>

              <span
                className="px-3 py-1 rounded-lg border theme-border font-mono text-xs truncate max-w-[260px]"
                style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
              >
                {report.resolvedTarget}
              </span>

              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 text-xs font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
                <span>
                  Busca concluída · {formatNumberPt(totalFindings)} achados · {sourcesUsedCount}{' '}
                  fontes
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print relative">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border theme-border text-xs font-medium hover:border-[var(--border-strong)] transition-colors"
                  style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar</span>
                  <ChevronDown className="w-3.5 h-3.5 theme-muted" />
                </button>
                {exportMenuOpen && (
                  <div
                    className="absolute right-0 mt-1.5 w-48 rounded-xl border theme-border shadow-2xl py-1 z-30"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <button
                      type="button"
                      onClick={exportFullJson}
                      className="w-full text-left px-3.5 py-2 text-xs hover:bg-[var(--bg-surface-hover)] flex items-center gap-2"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <FileText className="w-3.5 h-3.5 theme-muted" />
                      <span>Relatório completo (.json)</span>
                    </button>
                    {phonebookRows.length > 0 && (
                      <button
                        type="button"
                        onClick={exportHostsCsv}
                        className="w-full text-left px-3.5 py-2 text-xs hover:bg-[var(--bg-surface-hover)] flex items-center gap-2"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <Database className="w-3.5 h-3.5 theme-muted" />
                        <span>Catálogo de Hosts (.csv)</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  onToggleWatchlist(
                    report.kind,
                    report.resolvedTarget,
                    `${totalFindings} achados (${unifiedBreaches.length} bases)`,
                    unifiedBreaches.length > 0 ? 'warning' : 'info',
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                  watched
                    ? 'border-[var(--accent-via)] bg-[var(--bg-elevated)]'
                    : 'theme-border hover:border-[var(--border-strong)]'
                }`}
                style={{
                  backgroundColor: watched ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                  color: watched ? 'var(--accent-lavender)' : 'var(--text-primary)',
                }}
              >
                {watched ? (
                  <BellRing className="w-3.5 h-3.5" />
                ) : (
                  <Bell className="w-3.5 h-3.5" />
                )}
                <span>{watched ? 'Monitorado' : 'Monitorar'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                aria-label="Imprimir PDF"
                title="Imprimir PDF"
                className="p-2 rounded-xl border theme-border theme-muted hover:opacity-100 transition-opacity"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <Printer className="w-4 h-4" />
              </button>

              {!sidebarOpen && (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border theme-border text-xs font-medium"
                  style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                >
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                  <span>Enriquecimento</span>
                </button>
              )}
            </div>
          </div>

          {/* Main 2-Column Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT SIDEBAR: ENRIQUECIMENTO */}
            {sidebarOpen && (
              <aside
                className="lg:col-span-4 lg:sticky lg:top-24 rounded-2xl border theme-border overflow-hidden shadow-xl"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                {/* Header */}
                <div
                  className="px-4 py-3.5 border-b flex items-center justify-between gap-2"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl border theme-border flex items-center justify-center shrink-0"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    >
                      <Layers className="w-4 h-4" style={{ color: 'var(--accent-lavender)' }} />
                    </div>
                    <div className="min-w-0">
                      <h2
                        className="text-sm font-semibold leading-tight"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Enriquecimento
                      </h2>
                      <p className="text-[11px] theme-muted mt-0.5 tabular-nums">
                        {foundProfiles.length + report.ipRecords.length + (report.domainRecon ? 3 : 0)}{' '}
                        achados · {sourcesUsedCount} fontes
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(false)}
                    aria-label="Recolher painel lateral"
                    className="p-1.5 rounded-lg theme-muted hover:opacity-100 opacity-70 transition-opacity"
                  >
                    <PanelLeftClose className="w-4 h-4" />
                  </button>
                </div>

                {/* Filter + Jump Toolbar */}
                <div
                  className="px-3.5 py-2.5 border-b flex items-center gap-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 theme-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={enrichmentFilter}
                      onChange={(e) => setEnrichmentFilter(e.target.value)}
                      placeholder="Filtrar achado ou fonte..."
                      className="w-full pl-8 pr-2 py-1.5 text-xs bg-transparent focus:outline-none"
                      style={{ color: 'var(--text-primary)' }}
                    />
                  </div>
                  <select
                    aria-label="Ir para seção"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) scrollToSection(e.target.value);
                      e.target.value = '';
                    }}
                    className="px-2 py-1.5 rounded-lg border theme-border text-xs bg-transparent focus:outline-none cursor-pointer shrink-0"
                    style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                  >
                    <option value="">Ir para...</option>
                    <option value="sec-summary">Resumo</option>
                    <option value="sec-breaches">Vazamentos</option>
                    <option value="sec-stealer">Stealer Logs</option>
                    {report.domainRecon && <option value="sec-phonebook">Catálogo de Hosts</option>}
                  </select>
                </div>

                {/* Grouped Live Intelligence Cards */}
                <div className="p-3.5 space-y-5 max-h-[calc(100vh-220px)] overflow-y-auto">
                  {/* Perfis Públicos */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs px-1">
                      <span
                        className="inline-flex items-center gap-1.5 font-medium"
                        style={{ color: 'var(--accent-lavender)' }}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Perfis Públicos</span>
                        <span className="theme-muted font-mono tabular-nums">
                          {filteredProfiles.length}
                        </span>
                      </span>
                      {report.usernameCheck && (
                        <button
                          type="button"
                          onClick={() =>
                            onInvestigateTool('username', report.usernameCheck!.username)
                          }
                          className="text-[11px] theme-muted hover:opacity-100 underline underline-offset-2"
                        >
                          Ver todos
                        </button>
                      )}
                    </div>

                    {filteredProfiles.length === 0 ? (
                      <p
                        className="text-xs theme-muted px-3 py-2.5 rounded-xl border theme-border"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                      >
                        {report.usernameCheck
                          ? `Nenhum perfil encontrado para "${report.usernameCheck.username}".`
                          : 'Nenhuma correlação de username disponível.'}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {filteredProfiles.map((p) => {
                          const href = safeExternalHref(p.profileUrl);
                          return (
                            <div
                              key={`${p.platform}-${p.profileUrl}`}
                              className="group flex items-center justify-between gap-2.5 p-2.5 rounded-xl border theme-border hover:border-[var(--border-strong)] transition-colors"
                              style={{ backgroundColor: 'var(--bg-elevated)' }}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="w-8 h-8 rounded-full border theme-border flex items-center justify-center text-xs font-semibold shrink-0"
                                  style={{
                                    backgroundColor: 'var(--bg-surface)',
                                    color: 'var(--accent-lavender)',
                                  }}
                                >
                                  {p.platform.slice(0, 2).toUpperCase()}
                                </span>
                                <div className="min-w-0">
                                  <p
                                    className="text-xs font-semibold truncate"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {p.displayName || report.usernameCheck?.username}
                                  </p>
                                  <p className="text-[11px] theme-muted truncate">
                                    {p.platform} · {p.category}
                                  </p>
                                </div>
                              </div>
                              {href && (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Abrir perfil ${p.platform}`}
                                  className="p-1.5 rounded-lg theme-muted hover:opacity-100 opacity-75 shrink-0"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Rede & IP */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs px-1">
                      <span className="inline-flex items-center gap-1.5 font-medium text-sky-400">
                        <Globe className="w-3.5 h-3.5" />
                        <span>Rede</span>
                        <span className="theme-muted font-mono tabular-nums">
                          {filteredIps.length}
                        </span>
                      </span>
                    </div>

                    {filteredIps.length === 0 ? (
                      <p
                        className="text-xs theme-muted px-3 py-2.5 rounded-xl border theme-border"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                      >
                        Nenhum IP público resolvido para este alvo.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {filteredIps.map((ip) => (
                          <button
                            key={ip.ip}
                            type="button"
                            onClick={() => {
                              setPhonebookTab('ip_rdap');
                              scrollToSection('sec-phonebook');
                            }}
                            className="w-full text-left flex items-center justify-between gap-2.5 p-2.5 rounded-xl border theme-border hover:border-[var(--border-strong)] transition-colors"
                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-8 h-8 rounded-full border theme-border flex items-center justify-center shrink-0 text-sky-400"
                                style={{ backgroundColor: 'var(--bg-surface)' }}
                              >
                                <Globe className="w-3.5 h-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p
                                  className="text-xs font-mono font-semibold truncate"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {ip.ip}
                                </p>
                                <p className="text-[11px] theme-muted truncate">
                                  IP Intelligence ·{' '}
                                  {[ip.city, ip.countryCode, ip.org]
                                    .filter(Boolean)
                                    .join(' · ') || 'Público'}
                                </p>
                              </div>
                            </div>
                            <ArrowUpRight className="w-3.5 h-3.5 theme-muted shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Segurança & Infra rápida */}
                  {report.domainRecon && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs px-1">
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Postura DNS & Domínio</span>
                        </span>
                      </div>

                      <div
                        className="p-3 rounded-xl border theme-border space-y-2 text-xs"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="theme-muted">Registro SPF</span>
                          <span
                            className={
                              report.domainRecon.emailSecurity.hasSpf
                                ? 'text-emerald-400 font-medium'
                                : 'text-amber-400 font-medium'
                            }
                          >
                            {report.domainRecon.emailSecurity.hasSpf ? 'Configurado' : 'Ausente'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="theme-muted">Política DMARC</span>
                          <span
                            className={
                              report.domainRecon.emailSecurity.hasDmarc
                                ? 'text-emerald-400 font-mono font-medium'
                                : 'text-amber-400 font-medium'
                            }
                          >
                            {report.domainRecon.emailSecurity.hasDmarc
                              ? `p=${report.domainRecon.emailSecurity.dmarcPolicy || 'ativo'}`
                              : 'Ausente'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="theme-muted">Registrador RDAP</span>
                          <span
                            className="truncate max-w-[140px] font-medium"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {report.domainRecon.rdap.registrar || 'Indisponível'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </aside>
            )}

            {/* RIGHT MAIN REPORT COLUMN */}
            <div
              className={`${sidebarOpen ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-5 min-w-0`}
            >
              {/* A. SUMMARY CARD */}
              <section
                id="sec-summary"
                className="rounded-2xl border theme-border p-5 sm:p-6 space-y-5 scroll-mt-24 shadow-xl"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-8 h-8 rounded-lg border theme-border flex items-center justify-center"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    >
                      <Database className="w-4 h-4" style={{ color: 'var(--accent-lavender)' }} />
                    </div>
                    <h2
                      className="text-base font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Resumo
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 text-xs theme-muted">
                    <div className="flex items-center gap-0.5" aria-hidden="true">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <span
                          key={i}
                          className="w-1 h-3 rounded-sm"
                          style={{
                            backgroundColor:
                              i < sourcesUsedCount
                                ? 'var(--accent-lavender)'
                                : 'var(--border-subtle)',
                          }}
                        />
                      ))}
                    </div>
                    <span>{sourcesUsedCount} fontes OSINT ativas</span>
                  </div>
                </div>

                {/* Massive Hero Count */}
                <div className="flex flex-wrap items-baseline gap-3">
                  <span
                    className="text-4xl sm:text-[2.6rem] font-bold tracking-tight tabular-nums leading-none"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {formatNumberPt(totalFindings)}
                  </span>
                  <span className="text-sm font-medium theme-muted">Achados</span>
                  <span className="text-xs theme-muted">·</span>
                  <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    {sourcesUsedCount} módulos analisados
                  </span>
                </div>

                {/* 3 Clickable KPI Sub-cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* KPI 1: Vazamentos */}
                  <button
                    type="button"
                    onClick={() => scrollToSection('sec-breaches')}
                    className="group text-left rounded-xl border theme-border hover:border-[var(--border-strong)] p-4 transition-colors space-y-2.5"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-rose-400">
                        <PixelBreachIcon className="w-[18px] h-[18px] shrink-0" />
                        <span style={{ color: 'var(--text-primary)' }}>Vazamentos</span>
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 theme-muted group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                    <p
                      className="text-2xl font-bold tabular-nums leading-none"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatNumberPt(unifiedBreaches.length)}{' '}
                      <span className="text-xs font-normal theme-muted">bases</span>
                    </p>
                    <p className="text-[11px] theme-muted">
                      {totalExposedAccounts > 0
                        ? `${formatCompactPt(totalExposedAccounts)} registros globais`
                        : 'Bases HIBP & XposedOrNot'}
                    </p>
                  </button>

                  {/* KPI 2: Stealer Logs (E-mails & Senhas Vazadas — prévia de teste) */}
                  <button
                    type="button"
                    onClick={() => scrollToSection('sec-stealer')}
                    className="group text-left rounded-xl border theme-border hover:border-[var(--border-strong)] p-4 transition-colors space-y-2.5"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-amber-400">
                        <PixelStealerIcon className="w-[18px] h-[18px] shrink-0" />
                        <span style={{ color: 'var(--text-primary)' }}>Stealer Logs</span>
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 theme-muted group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                    <p
                      className="text-2xl font-bold tabular-nums leading-none"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatNumberPt(stealerLogs.length)}{' '}
                      <span className="text-xs font-normal theme-muted">logins vazados</span>
                    </p>
                    <p className="text-[11px] theme-muted">
                      1 alvo · {stealerDeviceCount} dispositivos · Dados teste
                    </p>
                  </button>

                  {/* KPI 3: Phonebook / Hosts */}
                  <button
                    type="button"
                    onClick={() =>
                      scrollToSection(report.domainRecon ? 'sec-phonebook' : 'sec-stealer')
                    }
                    className="group text-left rounded-xl border theme-border hover:border-[var(--border-strong)] p-4 transition-colors space-y-2.5"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
                        <PixelPhonebookIcon className="w-[18px] h-[18px] shrink-0" />
                        <span style={{ color: 'var(--text-primary)' }}>Catálogo de Hosts</span>
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 theme-muted group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                    <p
                      className="text-2xl font-bold tabular-nums leading-none"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatNumberPt(phonebookRows.length)}{' '}
                      <span className="text-xs font-normal theme-muted">hosts</span>
                    </p>
                    <p className="text-[11px] theme-muted">
                      {report.domainRecon
                        ? `${report.domainRecon.dns.mx.length} MX · Logs crt.sh`
                        : `${foundProfiles.length} plataformas indexadas`}
                    </p>
                  </button>
                </div>

                {/* Live Transparency Banner */}
                <div
                  className="rounded-xl border theme-border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div className="flex items-center gap-2 theme-muted">
                    <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-lavender)' }} />
                    <span>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        Inteligência aberta em tempo real
                      </strong>{' '}
                      — consulta pública via HIBP, XposedOrNot, Cloudflare DoH, RDAP, crt.sh e ipwho.is.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={exportFullJson}
                    className="px-3.5 py-1.5 rounded-full theme-btn-solid text-xs font-semibold whitespace-nowrap"
                  >
                    Baixar JSON completo
                  </button>
                </div>
              </section>

              {/* B. SECTION 1 — VAZAMENTOS DE DADOS (Data Breaches) */}
              <section
                id="sec-breaches"
                className="rounded-2xl border theme-border overflow-hidden scroll-mt-24 shadow-lg"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                {/* Accordion Header */}
                <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-9 h-9 rounded-xl border border-rose-500/25 bg-rose-500/10 flex items-center justify-center shrink-0"
                    >
                      <PixelBreachIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <h2
                        className="text-sm sm:text-base font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Vazamentos de Dados
                      </h2>
                      <p className="text-xs theme-muted tabular-nums">
                        {unifiedBreaches.length} base(s) ·{' '}
                        {formatCompactPt(totalExposedAccounts)} contas globais nos incidentes
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {unifiedBreaches.length > 0 && (
                      <button
                        type="button"
                        onClick={exportBreachesJson}
                        className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border theme-border text-xs font-medium theme-muted hover:opacity-100"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exportar JSON</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setBreachesOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border theme-border text-xs font-medium"
                      style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                    >
                      <span>
                        {breachesOpen
                          ? 'Recolher'
                          : `Mostrar ${unifiedBreaches.length} resultado(s)`}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          breachesOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {breachesOpen && (
                  <div
                    className="border-t px-5 py-4 space-y-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {unifiedBreaches.length === 0 ? (
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-4 flex items-center gap-3 text-xs sm:text-sm text-emerald-300">
                        <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-400" />
                        <span>
                          Nenhum vazamento público associado a{' '}
                          <strong className="font-mono">{report.resolvedTarget}</strong> nas bases
                          abertas HIBP e XposedOrNot.
                        </span>
                      </div>
                    ) : (
                      <>
                        {/* Search + Pagination Toolbar */}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="relative flex-1 min-w-[200px]">
                            <Search className="w-3.5 h-3.5 theme-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={breachFilter}
                              onChange={(e) => {
                                setBreachFilter(e.target.value);
                                setBreachPage(1);
                              }}
                              placeholder="Filtrar incidentes ou dados expostos..."
                              className="w-full pl-9 pr-3 py-2 rounded-xl border theme-border text-xs bg-transparent focus:outline-none"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                color: 'var(--text-primary)',
                              }}
                            />
                          </div>

                          <div className="flex items-center gap-2 text-xs theme-muted">
                            <span>
                              Página {breachPage} de {breachTotalPages}
                            </span>
                            <select
                              aria-label="Itens por página"
                              value={breachRowsPerPage}
                              onChange={(e) => {
                                setBreachRowsPerPage(Number(e.target.value));
                                setBreachPage(1);
                              }}
                              className="px-2 py-1.5 rounded-lg border theme-border bg-transparent text-xs"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              <option value={10}>10</option>
                              <option value={25}>25</option>
                            </select>
                            <button
                              type="button"
                              disabled={breachPage <= 1}
                              onClick={() => setBreachPage((p) => Math.max(1, p - 1))}
                              className="p-1.5 rounded-lg border theme-border disabled:opacity-40"
                              style={{ backgroundColor: 'var(--bg-elevated)' }}
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={breachPage >= breachTotalPages}
                              onClick={() =>
                                setBreachPage((p) => Math.min(breachTotalPages, p + 1))
                              }
                              className="p-1.5 rounded-lg border theme-border disabled:opacity-40"
                              style={{ backgroundColor: 'var(--bg-elevated)' }}
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Expandable Breach Cards (Matching OathNet Screenshot #7) */}
                        <div className="space-y-3">
                          {pagedBreaches.map((b) => {
                            const isOpen = expandedBreaches[b.name] ?? pagedBreaches.length <= 2;
                            const copyPayload = `${b.title} (${b.domain || report.resolvedTarget}) - Data: ${formatDatePt(
                              b.breachDate,
                            )} - Contas: ${formatNumberPt(b.pwnCount)} - Dados: ${b.dataClasses
                              .map(translateDataClass)
                              .join(', ')}`;

                            return (
                              <div
                                key={b.name}
                                className="rounded-xl border theme-border overflow-hidden"
                                style={{ backgroundColor: 'var(--bg-elevated)' }}
                              >
                                {/* Accordion Pill Header Row */}
                                <div
                                  onClick={() =>
                                    setExpandedBreaches((prev) => ({
                                      ...prev,
                                      [b.name]: !isOpen,
                                    }))
                                  }
                                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                                >
                                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                                    <span
                                      className="w-7 h-7 rounded-full border theme-border flex items-center justify-center text-[11px] font-bold shrink-0"
                                      style={{
                                        backgroundColor: 'var(--bg-surface)',
                                        color: 'var(--accent-lavender)',
                                      }}
                                    >
                                      {(b.title || b.name).slice(0, 2).toUpperCase()}
                                    </span>
                                    <span
                                      className="text-sm font-semibold truncate"
                                      style={{ color: 'var(--text-primary)' }}
                                    >
                                      {b.domain || b.name}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md border border-rose-500/25 bg-rose-500/10 text-rose-400 text-[11px] font-medium">
                                      1 base
                                    </span>
                                    <span className="text-xs theme-muted truncate">
                                      {b.title}
                                    </span>
                                    {b.breachDate && (
                                      <span className="px-2 py-0.5 rounded-md border border-rose-500/20 bg-rose-500/5 text-rose-300 font-mono text-[11px]">
                                        {formatDatePt(b.breachDate)}
                                      </span>
                                    )}
                                    {b.pwnCount > 0 && (
                                      <span className="px-2 py-0.5 rounded-md border theme-border text-[11px] font-mono theme-muted">
                                        {formatCompactPt(b.pwnCount)}
                                      </span>
                                    )}
                                  </div>
                                  <ChevronDown
                                    className={`w-4 h-4 theme-muted transition-transform shrink-0 ${
                                      isOpen ? 'rotate-180' : ''
                                    }`}
                                  />
                                </div>

                                {/* Detailed OathNet Breach Card Body */}
                                {isOpen && (
                                  <div
                                    className="border-t p-4 space-y-4"
                                    style={{
                                      borderColor: 'var(--border-subtle)',
                                      backgroundColor: 'var(--bg-surface)',
                                    }}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400 text-[11px] font-semibold tracking-wide">
                                          <PixelBreachIcon className="w-3.5 h-3.5" />
                                          VAZAMENTO
                                        </span>
                                        <span className="text-xs font-mono theme-muted">
                                          {b.name}
                                        </span>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        {b.breachDate && (
                                          <span className="px-2.5 py-1 rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-300 text-[11px] font-mono">
                                            {formatDatePt(b.breachDate)}
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => copyValue(`breach-${b.name}`, copyPayload)}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border theme-border text-xs theme-muted hover:opacity-100"
                                        >
                                          {copiedKey === `breach-${b.name}` ? (
                                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                                          ) : (
                                            <Copy className="w-3.5 h-3.5" />
                                          )}
                                          <span>Copiar</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onSelectBreach(b)}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border theme-border text-xs font-medium hover:border-[var(--border-strong)]"
                                          style={{ color: 'var(--text-primary)' }}
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                          <span>Detalhes</span>
                                        </button>
                                      </div>
                                    </div>

                                    {/* 2-Column Dark Metadata Field Grid */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                      <div
                                        className="rounded-lg border theme-border px-3.5 py-2.5"
                                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                                      >
                                        <span className="text-[10px] font-semibold uppercase tracking-wider theme-muted block mb-1">
                                          DOMÍNIO / ORIGEM
                                        </span>
                                        <span
                                          className="text-sm font-mono break-all"
                                          style={{ color: 'var(--text-primary)' }}
                                        >
                                          {b.domain || 'Não listado'}
                                        </span>
                                      </div>

                                      <div
                                        className="rounded-lg border theme-border px-3.5 py-2.5"
                                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                                      >
                                        <span className="text-[10px] font-semibold uppercase tracking-wider theme-muted block mb-1">
                                          REGISTROS EXPOSTOS
                                        </span>
                                        <span
                                          className="text-sm font-mono tabular-nums"
                                          style={{ color: 'var(--text-primary)' }}
                                        >
                                          {b.pwnCount > 0 ? formatNumberPt(b.pwnCount) : '—'}
                                        </span>
                                      </div>

                                      <div
                                        className="rounded-lg border theme-border px-3.5 py-2.5 sm:col-span-2"
                                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                                      >
                                        <span className="text-[10px] font-semibold uppercase tracking-wider theme-muted block mb-1">
                                          CATEGORIAS DE DADOS COMPROMETIDAS
                                        </span>
                                        <span
                                          className="text-xs leading-relaxed"
                                          style={{ color: 'var(--text-primary)' }}
                                        >
                                          {b.dataClasses.length > 0
                                            ? b.dataClasses.map(translateDataClass).join(' · ')
                                            : 'Metadados gerais do incidente'}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </section>

              {/* C. SECTION 2 — STEALER LOGS: E-MAILS & SENHAS VAZADAS (PRÉVIA COM DADOS DE TESTE) */}
              <section
                id="sec-stealer"
                className="rounded-2xl border theme-border overflow-hidden scroll-mt-24 shadow-lg"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                {/* Accordion Header */}
                <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl border border-amber-500/25 bg-amber-500/10 flex items-center justify-center shrink-0">
                      <PixelStealerIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2
                          className="text-sm sm:text-base font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          Stealer Logs: E-mails & Senhas Vazadas
                        </h2>
                        <span className="px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[10px] font-semibold uppercase tracking-wide">
                          Prévia · Dados de Teste
                        </span>
                      </div>
                      <p className="text-xs theme-muted tabular-nums mt-0.5">
                        {stealerLogs.length} credenciais fictícias de exemplo · {stealerDeviceCount}{' '}
                        dispositivos · <span className="font-mono">{report.resolvedTarget}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRevealAllPasswords((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border theme-border text-xs font-medium hover:border-[var(--border-strong)] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: revealAllPasswords ? 'var(--accent-lavender)' : 'var(--text-primary)',
                      }}
                    >
                      {revealAllPasswords ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {revealAllPasswords
                          ? 'Ocultar todas as senhas'
                          : 'Mostrar todas as senhas'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStealerOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border theme-border text-xs font-medium"
                      style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                    >
                      <span>
                        {stealerOpen
                          ? 'Recolher'
                          : `Mostrar ${stealerLogs.length} resultados`}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          stealerOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {stealerOpen && (
                  <div
                    className="border-t px-5 py-4 space-y-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {/* Clear Demo Banner */}
                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 flex items-start sm:items-center gap-2.5 text-xs text-amber-200/90">
                      <KeyRound className="w-4 h-4 shrink-0 text-amber-400 mt-0.5 sm:mt-0" />
                      <span>
                        <strong>Modo de demonstração visual:</strong> os endereços Gmail e senhas
                        exibidos abaixo são <strong>fictícios de teste</strong> para visualizar o
                        formato de Stealer Logs vinculado a{' '}
                        <span className="font-mono">{report.resolvedTarget}</span>.
                      </span>
                    </div>

                    {/* Filter & Pagination Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search className="w-3.5 h-3.5 theme-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={stealerFilter}
                          onChange={(e) => {
                            setStealerFilter(e.target.value);
                            setStealerPage(1);
                          }}
                          placeholder="Filtrar por Gmail, URL, dispositivo ou stealer..."
                          className="w-full pl-9 pr-3 py-2 rounded-xl border theme-border text-xs bg-transparent focus:outline-none"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs theme-muted">
                        <div
                          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border theme-border"
                          style={{ backgroundColor: 'var(--bg-elevated)' }}
                        >
                          <ArrowDownUp className="w-3.5 h-3.5 theme-muted shrink-0" />
                          <select
                            aria-label="Ordenar por data de vazamento"
                            value={stealerSort}
                            onChange={(e) => {
                              setStealerSort(e.target.value as 'newest' | 'oldest');
                              setStealerPage(1);
                            }}
                            className="bg-transparent text-xs focus:outline-none cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <option value="newest">Data: Mais recentes</option>
                            <option value="oldest">Data: Mais antigas</option>
                          </select>
                        </div>

                        <span>
                          Página {stealerPage} de {stealerTotalPages}
                        </span>
                        <select
                          aria-label="Stealer logs por página"
                          value={stealerRowsPerPage}
                          onChange={(e) => {
                            setStealerRowsPerPage(Number(e.target.value));
                            setStealerPage(1);
                          }}
                          className="px-2 py-1.5 rounded-lg border theme-border bg-transparent text-xs"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <option value={10}>10</option>
                          <option value={25}>25</option>
                        </select>
                        <button
                          type="button"
                          disabled={stealerPage <= 1}
                          onClick={() => setStealerPage((p) => Math.max(1, p - 1))}
                          className="p-1.5 rounded-lg border theme-border disabled:opacity-40"
                          style={{ backgroundColor: 'var(--bg-elevated)' }}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={stealerPage >= stealerTotalPages}
                          onClick={() =>
                            setStealerPage((p) => Math.min(stealerTotalPages, p + 1))
                          }
                          className="p-1.5 rounded-lg border theme-border disabled:opacity-40"
                          style={{ backgroundColor: 'var(--bg-elevated)' }}
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* OathNet-style Stealer Log Credential Cards */}
                    <div className="space-y-3">
                      {pagedStealerLogs.length === 0 ? (
                        <p className="text-xs theme-muted text-center py-6">
                          Nenhuma credencial de teste corresponde ao filtro digitado.
                        </p>
                      ) : (
                        pagedStealerLogs.map((entry) => {
                          const isShown =
                            revealAllPasswords || Boolean(revealedPasswords[entry.id]);
                          const entryHref = safeExternalHref(entry.url);
                          return (
                            <div
                              key={entry.id}
                              className="rounded-xl border theme-border p-4 space-y-3"
                              style={{ backgroundColor: 'var(--bg-elevated)' }}
                            >
                              {/* Top Metadata Pill Row */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[11px] font-semibold">
                                    <PixelStealerIcon className="w-3.5 h-3.5" />
                                    STEALER LOG
                                  </span>
                                  <span
                                    className="px-2 py-0.5 rounded-md border theme-border font-mono text-[11px]"
                                    style={{
                                      backgroundColor: 'var(--bg-surface)',
                                      color: 'var(--accent-lavender)',
                                    }}
                                  >
                                    {entry.stealer}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[11px] font-mono theme-muted">
                                    <Laptop className="w-3 h-3" />
                                    {entry.deviceId} · {entry.country}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2">
                                  <span className="px-2 py-0.5 rounded-md border theme-border font-mono text-[11px] theme-muted">
                                    {formatDatePt(entry.capturedAt)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedPasswords((prev) => ({
                                        ...prev,
                                        [entry.id]: !isShown,
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border theme-border text-xs theme-muted hover:opacity-100"
                                    style={{ backgroundColor: 'var(--bg-surface)' }}
                                  >
                                    {isShown ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isShown ? 'Ocultar' : 'Mostrar'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyValue(
                                        `stl-${entry.id}`,
                                        `${entry.email}:${entry.password} (${entry.url})`,
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border theme-border text-xs theme-muted hover:opacity-100"
                                    style={{ backgroundColor: 'var(--bg-surface)' }}
                                  >
                                    {copiedKey === `stl-${entry.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span>Copiar</span>
                                  </button>
                                </div>
                              </div>

                              {/* Credential Fields Grid */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div
                                  className="rounded-lg border theme-border px-3.5 py-2.5 sm:col-span-2"
                                  style={{ backgroundColor: 'var(--bg-surface)' }}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider theme-muted">
                                      URL DE ORIGEM
                                    </span>
                                    {entryHref && (
                                      <a
                                        href={entryHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={`Acessar site ${entry.url}`}
                                        title="Acessar site"
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border theme-border text-[11px] font-medium hover:border-[var(--border-strong)] transition-colors shrink-0"
                                        style={{
                                          backgroundColor: 'var(--bg-elevated)',
                                          color: 'var(--accent-lavender)',
                                        }}
                                      >
                                        <ExternalLink className="w-3 h-3" />
                                        <span>Acessar site</span>
                                      </a>
                                    )}
                                  </div>
                                  <span
                                    className="text-xs font-mono break-all"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {entry.url}
                                  </span>
                                </div>

                                <div
                                  className="rounded-lg border theme-border px-3.5 py-2.5"
                                  style={{ backgroundColor: 'var(--bg-surface)' }}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider theme-muted">
                                      E-MAIL / USUÁRIO (TESTE)
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyValue(`stl-email-${entry.id}`, entry.email)
                                      }
                                      aria-label={`Copiar e-mail ${entry.email}`}
                                      title="Copiar e-mail"
                                      className="p-1 rounded-md theme-muted hover:opacity-100 opacity-75 transition-opacity shrink-0"
                                    >
                                      {copiedKey === `stl-email-${entry.id}` ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                  <span
                                    className="text-sm font-mono break-all"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {entry.email}
                                  </span>
                                </div>

                                <div
                                  className="rounded-lg border theme-border px-3.5 py-2.5"
                                  style={{ backgroundColor: 'var(--bg-surface)' }}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider theme-muted">
                                      SENHA (TESTE)
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyValue(`stl-pass-${entry.id}`, entry.password)
                                      }
                                      aria-label={`Copiar senha de ${entry.email}`}
                                      title="Copiar senha"
                                      className="p-1 rounded-md theme-muted hover:opacity-100 opacity-75 transition-opacity shrink-0"
                                    >
                                      {copiedKey === `stl-pass-${entry.id}` ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                  <span
                                    className="text-sm font-mono break-all"
                                    style={{
                                      color: isShown
                                        ? 'var(--accent-lavender)'
                                        : 'var(--text-muted)',
                                    }}
                                  >
                                    {isShown ? entry.password : '••••••••••••'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* D. SECTION 3 — CATÁLOGO DE HOSTS / PHONEBOOK (Matching OathNet Screenshot #8) */}
              {report.domainRecon && (
                <section
                  id="sec-phonebook"
                  className="rounded-2xl border theme-border overflow-hidden scroll-mt-24 shadow-xl"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  {/* Header */}
                  <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl border border-emerald-500/25 bg-emerald-500/10 flex items-center justify-center shrink-0"
                      >
                        <PixelPhonebookIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h2
                          className="text-sm sm:text-base font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          Catálogo de Hosts (Phonebook)
                        </h2>
                        <p className="text-xs theme-muted truncate">
                          <span className="font-mono">{report.domainRecon.domain}</span> ·{' '}
                          {phonebookRows.length} host(s) · {report.domainRecon.dns.mx.length} MX
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          copyValue(
                            'all-hosts',
                            filteredPhonebookRows.map((h) => h.host).join('\n'),
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border theme-border text-xs font-medium theme-muted hover:opacity-100"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                      >
                        {copiedKey === 'all-hosts' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>Copiar</span>
                      </button>

                      <span
                        className="px-2.5 py-1.5 rounded-lg border theme-border text-xs font-mono"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {phonebookRows.length} carregados
                      </span>

                      <button
                        type="button"
                        onClick={() => setPhonebookOpen((v) => !v)}
                        aria-label="Alternar seção Catálogo de Hosts"
                        className="p-1.5 rounded-lg border theme-border theme-muted hover:opacity-100"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${
                            phonebookOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {phonebookOpen && (
                    <div
                      className="border-t px-5 py-4 space-y-4"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {/* Tabs + Summary Counter */}
                      <div
                        className="flex flex-wrap items-center justify-between gap-3 border-b"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center gap-5">
                          <button
                            type="button"
                            onClick={() => setPhonebookTab('hosts')}
                            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                              phonebookTab === 'hosts'
                                ? 'border-amber-400 text-amber-300'
                                : 'border-transparent theme-muted'
                            }`}
                          >
                            <Network className="w-3.5 h-3.5" />
                            <span>Hosts</span>
                            <span className="font-mono opacity-80">{phonebookRows.length}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPhonebookTab('dns')}
                            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                              phonebookTab === 'dns'
                                ? 'border-amber-400 text-amber-300'
                                : 'border-transparent theme-muted'
                            }`}
                          >
                            <Database className="w-3.5 h-3.5" />
                            <span>Registros DNS</span>
                            <span className="font-mono opacity-80">{dnsRows.length}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPhonebookTab('mx')}
                            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                              phonebookTab === 'mx'
                                ? 'border-amber-400 text-amber-300'
                                : 'border-transparent theme-muted'
                            }`}
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>MX / E-mail</span>
                            <span className="font-mono opacity-80">
                              {report.domainRecon.dns.mx.length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPhonebookTab('ip_rdap')}
                            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                              phonebookTab === 'ip_rdap'
                                ? 'border-amber-400 text-amber-300'
                                : 'border-transparent theme-muted'
                            }`}
                          >
                            <Globe className="w-3.5 h-3.5" />
                            <span>IPs & RDAP</span>
                            <span className="font-mono opacity-80">{report.ipRecords.length}</span>
                          </button>
                        </div>

                        <div className="text-[11px] theme-muted pb-2">
                          Exibindo{' '}
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {pagedHosts.length}
                          </strong>{' '}
                          · Total{' '}
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {filteredPhonebookRows.length}
                          </strong>
                        </div>
                      </div>

                      {phonebookTab === 'hosts' && (
                        <>
                          {/* Search + Filter Controls Bar */}
                          <div className="space-y-2.5">
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 theme-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={hostSearch}
                                onChange={(e) => {
                                  setHostSearch(e.target.value);
                                  setHostPage(1);
                                }}
                                placeholder="Filtrar hosts carregados (ex.: admin, api, auth, loja)..."
                                className="w-full pl-9 pr-4 py-2.5 rounded-xl border theme-border text-xs font-mono bg-transparent focus:outline-none placeholder:font-sans"
                                style={{
                                  backgroundColor: 'var(--bg-elevated)',
                                  color: 'var(--text-primary)',
                                }}
                              />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                aria-label="Filtrar por nível de risco"
                                value={hostRiskFilter}
                                onChange={(e) => {
                                  setHostRiskFilter(
                                    e.target.value as 'all' | 'high' | 'medium' | 'low',
                                  );
                                  setHostPage(1);
                                }}
                                className="px-3 py-2 rounded-xl border theme-border text-xs bg-transparent focus:outline-none"
                                style={{
                                  backgroundColor: 'var(--bg-elevated)',
                                  color: 'var(--text-primary)',
                                }}
                              >
                                <option value="all">Todos os níveis de risco</option>
                                <option value="high">Risco alto</option>
                                <option value="medium">Risco médio</option>
                                <option value="low">Risco baixo</option>
                              </select>

                              <div
                                className="flex items-center gap-2 px-3 py-2 rounded-xl border theme-border text-xs"
                                style={{ backgroundColor: 'var(--bg-elevated)' }}
                              >
                                <ArrowDownUp className="w-3.5 h-3.5 theme-muted shrink-0" />
                                <select
                                  aria-label="Ordenar hosts"
                                  value={hostSort}
                                  onChange={(e) => setHostSort(e.target.value as 'risk' | 'alpha')}
                                  className="w-full bg-transparent focus:outline-none"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  <option value="risk">Risco primeiro</option>
                                  <option value="alpha">Ordem alfabética (A–Z)</option>
                                </select>
                              </div>

                              <label
                                className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl border theme-border text-xs cursor-pointer select-none"
                                style={{
                                  backgroundColor: 'var(--bg-elevated)',
                                  color: 'var(--text-primary)',
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={priorityOnly}
                                  onChange={(e) => {
                                    setPriorityOnly(e.target.checked);
                                    setHostPage(1);
                                  }}
                                  className="accent-amber-400"
                                />
                                <span>Somente prioridade</span>
                              </label>
                            </div>
                          </div>

                          {/* Phonebook Hosts Table */}
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr
                                  className="border-b theme-muted"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                >
                                  <th className="py-2.5 px-2">Host</th>
                                  <th className="py-2.5 px-2 hidden sm:table-cell">Categoria</th>
                                  <th className="py-2.5 px-2">Risco</th>
                                  <th className="py-2.5 px-2">Origem</th>
                                  <th className="py-2.5 px-2 text-right">Ações</th>
                                </tr>
                              </thead>
                              <tbody>
                                {pagedHosts.length === 0 ? (
                                  <tr>
                                    <td colSpan={5} className="py-8 text-center theme-muted">
                                      Nenhum host corresponde aos filtros aplicados.
                                    </td>
                                  </tr>
                                ) : (
                                  pagedHosts.map((row) => (
                                    <tr
                                      key={row.host}
                                      className="border-t hover:bg-[var(--bg-elevated)] transition-colors"
                                      style={{ borderColor: 'var(--border-subtle)' }}
                                    >
                                      <td className="py-3 px-2 font-mono">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span style={{ color: 'var(--text-primary)' }}>
                                            {row.host}
                                          </span>
                                          {row.priority && (
                                            <span className="px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-300 font-sans text-[10px] font-semibold">
                                              Prioridade
                                            </span>
                                          )}
                                        </div>
                                      </td>

                                      <td className="py-3 px-2 theme-muted hidden sm:table-cell">
                                        {row.category}
                                      </td>

                                      <td className="py-3 px-2">
                                        {row.risk === 'high' && (
                                          <span className="px-2 py-0.5 rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-400 font-semibold">
                                            alto
                                          </span>
                                        )}
                                        {row.risk === 'medium' && (
                                          <span className="px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-300 font-semibold">
                                            médio
                                          </span>
                                        )}
                                        {row.risk === 'low' && (
                                          <span className="px-2 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-semibold">
                                            baixo
                                          </span>
                                        )}
                                      </td>

                                      <td className="py-3 px-2 font-mono theme-muted">
                                        {row.dnsResolved ? 'DNS ativo' : row.sourceLabel}
                                      </td>

                                      <td className="py-3 px-2 text-right">
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => copyValue(`h-${row.host}`, row.host)}
                                            aria-label={`Copiar ${row.host}`}
                                            title="Copiar host"
                                            className="p-1.5 rounded-lg border theme-border theme-muted hover:opacity-100"
                                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                                          >
                                            {copiedKey === `h-${row.host}` ? (
                                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                                            ) : (
                                              <Copy className="w-3.5 h-3.5" />
                                            )}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => onAutoSearch(row.host)}
                                            aria-label={`Investigar ${row.host}`}
                                            title={`Investigar ${row.host}`}
                                            className="p-1.5 rounded-lg border theme-border theme-muted hover:opacity-100"
                                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                                          >
                                            <ExternalLink className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>

                          {/* Footer Pagination */}
                          <div
                            className="pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs theme-muted"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <span>
                              Exibindo{' '}
                              {filteredPhonebookRows.length === 0
                                ? 0
                                : (hostPage - 1) * hostRowsPerPage + 1}
                              –
                              {Math.min(
                                hostPage * hostRowsPerPage,
                                filteredPhonebookRows.length,
                              )}{' '}
                              de {filteredPhonebookRows.length}
                            </span>

                            <div className="flex items-center gap-2">
                              <span>Linhas</span>
                              <select
                                aria-label="Linhas por página"
                                value={hostRowsPerPage}
                                onChange={(e) => {
                                  setHostRowsPerPage(Number(e.target.value));
                                  setHostPage(1);
                                }}
                                className="px-2 py-1 rounded-lg border theme-border bg-transparent text-xs"
                                style={{
                                  backgroundColor: 'var(--bg-elevated)',
                                  color: 'var(--text-primary)',
                                }}
                              >
                                <option value={20}>20</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                              </select>
                              <button
                                type="button"
                                disabled={hostPage <= 1}
                                onClick={() => setHostPage((p) => Math.max(1, p - 1))}
                                className="p-1.5 rounded-lg border theme-border disabled:opacity-40"
                                style={{ backgroundColor: 'var(--bg-elevated)' }}
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-mono tabular-nums">
                                {hostPage}/{hostTotalPages}
                              </span>
                              <button
                                type="button"
                                disabled={hostPage >= hostTotalPages}
                                onClick={() =>
                                  setHostPage((p) => Math.min(hostTotalPages, p + 1))
                                }
                                className="p-1.5 rounded-lg border theme-border disabled:opacity-40"
                                style={{ backgroundColor: 'var(--bg-elevated)' }}
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </>
                      )}

                      {phonebookTab === 'dns' && (
                        <div className="overflow-x-auto rounded-xl border theme-border">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr
                                className="border-b theme-muted"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  backgroundColor: 'var(--bg-elevated)',
                                }}
                              >
                                <th className="py-2.5 px-4">Tipo</th>
                                <th className="py-2.5 px-4">Valor</th>
                                <th className="py-2.5 px-4 text-right">TTL</th>
                              </tr>
                            </thead>
                            <tbody>
                              {dnsRows.map((row, idx) => (
                                <tr
                                  key={`${row.type}-${idx}`}
                                  className="border-t"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                >
                                  <td className="py-2.5 px-4 font-mono font-semibold text-amber-300">
                                    {row.type}
                                  </td>
                                  <td
                                    className="py-2.5 px-4 font-mono break-all"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {row.value}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono theme-muted tabular-nums">
                                    {row.ttl}s
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {phonebookTab === 'mx' && (
                        <div className="space-y-2">
                          {report.domainRecon.dns.mx.length === 0 ? (
                            <p className="text-xs theme-muted py-4">
                              Nenhum servidor MX configurado para este domínio.
                            </p>
                          ) : (
                            report.domainRecon.dns.mx.map((mx) => (
                              <div
                                key={mx.exchange}
                                className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border theme-border text-xs"
                                style={{ backgroundColor: 'var(--bg-elevated)' }}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="px-2 py-0.5 rounded-md border theme-border font-mono theme-muted">
                                    PRI {mx.priority}
                                  </span>
                                  <span
                                    className="font-mono truncate"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {mx.exchange}
                                  </span>
                                </div>
                                <span className="font-mono theme-muted shrink-0">TTL {mx.ttl}s</span>
                              </div>
                            ))
                          )}
                        </div>
                      )}

                      {phonebookTab === 'ip_rdap' && (
                        <div className="space-y-3">
                          {report.ipRecords.map((ip) => (
                            <div
                              key={ip.ip}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border theme-border text-xs"
                              style={{ backgroundColor: 'var(--bg-elevated)' }}
                            >
                              <div className="space-y-0.5">
                                <p
                                  className="font-mono font-semibold"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {ip.ip}
                                </p>
                                <p className="theme-muted">
                                  {[ip.org || ip.isp, ip.city, ip.country].filter(Boolean).join(' · ') || 'Público'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onAutoSearch(ip.ip)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border theme-border text-xs font-medium"
                                style={{ color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface)' }}
                              >
                                <span>Investigar IP</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}

                          {report.domainRecon.rdap.available && (
                            <div
                              className="rounded-xl border theme-border px-4 py-3 text-xs space-y-1"
                              style={{ backgroundColor: 'var(--bg-elevated)' }}
                            >
                              <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                RDAP: {report.domainRecon.rdap.registrar || 'Registrador não informado'}
                              </p>
                              <p className="font-mono theme-muted">
                                Criado: {formatDatePt(report.domainRecon.rdap.registeredAt)} · Expira:{' '}
                                {formatDatePt(report.domainRecon.rdap.expiresAt)}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
        </>
      )}

      {/* Floating Scroll To Top Pill Button (matching OathNet Screenshots #3-#8) */}
      {showTopBtn && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-4 py-2 rounded-full floating-nav-shell text-xs font-medium shadow-2xl hover:opacity-100 opacity-95 transition-opacity no-print"
          style={{ color: 'var(--text-primary)' }}
        >
          <ArrowUp className="w-3.5 h-3.5" />
          <span>Topo</span>
        </button>
      )}
    </div>
  );
}
