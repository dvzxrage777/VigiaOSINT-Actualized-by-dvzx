import { useState, type FormEvent } from 'react';
import {
  Search,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Clock,
  Trash2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type {
  BreachesResponse,
  BreachRecord,
  NavSection,
  SearchHistoryItem,
  ThemeId,
} from '../types';
import {
  detectQueryType,
  formatCompactPt,
  formatDatePt,
  formatNumberPt,
  translateDataClass,
} from '../utils/format';
import { KeypadShowcase } from './KeypadShowcase';
import { HeroShieldVisual } from './HeroShieldVisual';

import fingerprintImg from '../assets/images/fingerprint_particles_1798546786431.jpg';
import bentoRadarImg from '../assets/images/bento_radar_3d_1798546786349.jpg';
import bentoChipImg from '../assets/images/bento_api_chip_3d_1798546789204.jpg';
import bentoReportsImg from '../assets/images/bento_reports_3d_1798546787415.jpg';
import bentoGlobeImg from '../assets/images/bento_globe_dots_1798546787749.jpg';

type SearchMode = 'auto' | 'email' | 'domain' | 'ip' | 'username';

interface OverviewViewProps {
  catalog: BreachesResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onAutoSearch: (rawQuery: string) => void;
  onQuickSearch: (type: 'email' | 'domain' | 'ip' | 'username', value: string) => void;
  onNavigate: (section: NavSection) => void;
  onSelectBreach: (breach: BreachRecord) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  theme: ThemeId;
  isSignedIn: boolean;
  history: SearchHistoryItem[];
  onClearHistory: () => void;
}

const SEARCH_MODES: Array<{ id: SearchMode; label: string; placeholder: string }> = [
  {
    id: 'auto',
    label: 'Automático',
    placeholder: 'Pesquise URL, domínio, e-mail, IP público ou username...',
  },
  { id: 'email', label: 'E-mail', placeholder: 'ex.: nome@empresa.com.br' },
  { id: 'domain', label: 'Domínio', placeholder: 'ex.: adobe.com, cloudflare.com' },
  { id: 'ip', label: 'IP', placeholder: 'ex.: 1.1.1.1 ou 8.8.8.8' },
  { id: 'username', label: 'Username', placeholder: 'ex.: torvalds' },
];

const CHART_PALETTE: Record<
  ThemeId,
  { stroke: string; fill: string; grid: string; tick: string; bg: string; border: string; text: string }
> = {
  oathnet: {
    stroke: '#B5A3FF',
    fill: '#8B5CF6',
    grid: '#1D1930',
    tick: '#9A93B8',
    bg: '#0A0812',
    border: '#322A52',
    text: '#F6F4FF',
  },
  cobalt: {
    stroke: '#38BDF8',
    fill: '#2563EB',
    grid: '#182644',
    tick: '#8DA2C6',
    bg: '#091022',
    border: '#2A4375',
    text: '#F0F6FF',
  },
  obsidian: {
    stroke: '#E4E4E7',
    fill: '#71717A',
    grid: '#1F1F28',
    tick: '#8E8EA0',
    bg: '#0B0B0F',
    border: '#323241',
    text: '#F4F4F7',
  },
  light: {
    stroke: '#6D28D9',
    fill: '#7C3AED',
    grid: '#E2DDF0',
    tick: '#5C5478',
    bg: '#FFFFFF',
    border: '#CBC2E4',
    text: '#100C22',
  },
};

export function OverviewView({
  catalog,
  loading,
  error,
  onRefresh,
  onAutoSearch,
  onQuickSearch,
  onNavigate,
  onSelectBreach,
  theme,
  history,
  onClearHistory,
}: OverviewViewProps) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('auto');
  const [chartMetric, setChartMetric] = useState<'accounts' | 'breaches'>('accounts');

  const activeMode = SEARCH_MODES.find((m) => m.id === mode) || SEARCH_MODES[0];
  const cp = CHART_PALETTE[theme];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    if (mode === 'auto') {
      onAutoSearch(cleaned);
      return;
    }
    const resolvedType = mode === 'domain' && cleaned.includes('://') ? detectQueryType(cleaned) : mode;
    onQuickSearch(resolvedType, cleaned);
  };

  const recentBreaches = catalog ? catalog.breaches.slice(0, 5) : [];
  const yearlyData = catalog
    ? catalog.stats.yearlyTrend.filter((d) => Number(d.year) >= 2014)
    : [];
  const recentHistory = history.slice(0, 5);

  return (
    <div className="w-full">
      {/* 1. FULL-BLEED COSMIC HERO (Matching Screenshot #2) */}
      <section className="cosmic-horizon relative w-full pt-6 sm:pt-8 md:pt-12 pb-14 md:pb-20">
        <div
          className="pointer-events-none absolute inset-0 -z-[1] hero-ambient-glow"
          aria-hidden="true"
        />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-8 sm:gap-5 lg:gap-8 items-center">
            {/* Left column: strictly headline + concise subtitle + quiet source line */}
            <div className="sm:col-span-5 space-y-3.5 sm:space-y-4 lg:space-y-5">
              <h1
                className="text-3xl sm:text-[1.95rem] md:text-4xl lg:text-[3.35rem] font-semibold tracking-[-0.035em] leading-[1.06] [text-wrap:balance]"
                style={{ color: 'var(--text-primary)' }}
              >
                Veja o que está exposto com{' '}
                <span className="theme-accent-text">VigiaOSINT</span>
              </h1>

              <p className="text-sm md:text-base lg:text-lg theme-muted max-w-md leading-relaxed">
                Verifique e-mails, usernames, domínios e IPs públicos em bases abertas de vazamento
                e infraestrutura.
              </p>

              <p className="text-xs theme-muted pt-0.5 tracking-wide">
                HIBP <span aria-hidden="true">·</span> XposedOrNot <span aria-hidden="true">·</span>{' '}
                RDAP <span aria-hidden="true">·</span> crt.sh
              </p>
            </div>

            {/* Right column: pixel-crisp halftone shield with Santa hat, orbits, and real metrics */}
            <div className="sm:col-span-7 flex flex-col items-center">
              <HeroShieldVisual
                catalog={catalog}
                onSelectBreach={onSelectBreach}
                theme={theme}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. CENTERED OMNIBOX + REAL HISTORY STRIP (Matching Screenshot #3 top) */}
      <section
        id="omnibox-search"
        className="relative z-20 max-w-4xl mx-auto px-4 sm:px-6 -mt-6 sm:-mt-8 pb-6 scroll-mt-24"
      >
        <div className="rounded-2xl theme-omnibox-ring p-2.5 sm:p-3 backdrop-blur-md">
          <div
            className="flex items-center justify-between gap-2 px-1 pb-2.5 overflow-x-auto border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1">
              {SEARCH_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    mode === m.id ? 'theme-btn-solid' : 'theme-muted hover:opacity-100 opacity-80'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('password')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg theme-muted hover:opacity-100 opacity-80 transition-opacity whitespace-nowrap shrink-0"
            >
              Senhas (local)
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5 pt-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 theme-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="hero-search-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={activeMode.placeholder}
                aria-label="Pesquisa de inteligência"
                className="w-full pl-10 pr-4 py-3 text-sm font-mono bg-transparent focus:outline-none rounded-lg placeholder:font-sans"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl theme-btn-solid text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <span>Buscar</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Real search history strip or quick examples */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-2 pt-3 text-xs theme-muted">
          {recentHistory.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 shrink-0">
                <Clock className="w-3.5 h-3.5" />
                <span>Histórico:</span>
              </span>
              {recentHistory.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    mode === 'auto' ? onAutoSearch(item.value) : onQuickSearch(item.type, item.value)
                  }
                  className="font-mono px-2.5 py-1 rounded-full border theme-border hover:border-[var(--border-strong)] transition-colors truncate max-w-[180px]"
                  style={{ color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface)' }}
                >
                  {item.value}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Exemplos:</span>
              <button
                type="button"
                onClick={() =>
                  mode === 'auto' ? onAutoSearch('adobe.com') : onQuickSearch('domain', 'adobe.com')
                }
                className="font-mono underline underline-offset-4 hover:opacity-100 opacity-85"
                style={{ color: 'var(--text-primary)' }}
              >
                adobe.com
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() =>
                  mode === 'auto' ? onAutoSearch('1.1.1.1') : onQuickSearch('ip', '1.1.1.1')
                }
                className="font-mono underline underline-offset-4 hover:opacity-100 opacity-85"
                style={{ color: 'var(--text-primary)' }}
              >
                1.1.1.1
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() =>
                  mode === 'auto' ? onAutoSearch('torvalds') : onQuickSearch('username', 'torvalds')
                }
                className="font-mono underline underline-offset-4 hover:opacity-100 opacity-85"
                style={{ color: 'var(--text-primary)' }}
              >
                torvalds
              </button>
            </div>
          )}

          {recentHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1 hover:opacity-100 opacity-80 transition-opacity whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar</span>
            </button>
          )}
        </div>
      </section>

      {/* 3. FULL-BLEED MASSIVE COUNTER + SINGLE FRAMED CHART CARD (Matching Screenshot #3 bottom) */}
      <section className="cosmic-horizon relative w-full py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          {error && !catalog ? (
            <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-5 py-4 flex items-center justify-between gap-4">
              <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
              {/* Massive live number left */}
              <div className="lg:col-span-5 space-y-6">
                <div>
                  <p
                    className="text-5xl sm:text-6xl font-semibold tracking-[-0.04em] tabular-nums leading-none"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {catalog ? formatCompactPt(catalog.stats.totalExposedAccounts) : '—'}
                  </p>
                  <p
                    className="text-lg font-medium mt-3"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Registros totais
                  </p>
                  <p className="text-sm theme-muted mt-1.5 leading-relaxed max-w-sm">
                    Soma consolidada de contas expostas em incidentes públicos indexados pelo Have
                    I Been Pwned.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-6 max-w-xs">
                  <div>
                    <p
                      className="text-2xl font-semibold tabular-nums"
                      style={{ color: 'var(--accent-lavender)' }}
                    >
                      {catalog ? formatNumberPt(catalog.stats.verifiedBreaches) : '—'}
                    </p>
                    <p className="text-xs theme-muted mt-0.5">Bases verificadas</p>
                  </div>
                  <div>
                    <p
                      className="text-2xl font-semibold tabular-nums"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {catalog ? formatNumberPt(catalog.stats.breachesLast12Months) : '—'}
                    </p>
                    <p className="text-xs theme-muted mt-0.5">Últimos 12 meses</p>
                  </div>
                </div>

                {catalog && (
                  <p className="text-xs theme-muted">
                    Última base catalogada em {formatDatePt(catalog.stats.latestBreachDate)}
                  </p>
                )}
              </div>

              {/* Single sleek dark framed AreaChart card right */}
              <div
                className="lg:col-span-7 rounded-2xl border theme-border p-5 sm:p-6 shadow-2xl"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                  <div>
                    <h2
                      className="text-sm sm:text-base font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Evolução anual de registros expostos
                    </h2>
                    <p className="text-xs theme-muted mt-0.5">
                      Dados públicos consolidados desde 2014
                    </p>
                  </div>
                  <div
                    className="inline-flex items-center p-1 rounded-full border theme-border self-start sm:self-auto"
                    style={{ backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setChartMetric('accounts')}
                      className={`px-3 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                        chartMetric === 'accounts' ? 'theme-btn-solid' : 'theme-muted'
                      }`}
                    >
                      Contas
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMetric('breaches')}
                      className={`px-3 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                        chartMetric === 'breaches' ? 'theme-btn-solid' : 'theme-muted'
                      }`}
                    >
                      Incidentes
                    </button>
                  </div>
                </div>

                <div className="h-[245px] w-full">
                  {loading && yearlyData.length === 0 ? (
                    <div
                      className="h-full w-full rounded-xl animate-pulse"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    />
                  ) : yearlyData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={yearlyData}
                        margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="oathnetAreaGlow" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={cp.fill} stopOpacity={0.38} />
                            <stop offset="100%" stopColor={cp.stroke} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="2 6" stroke={cp.grid} vertical={false} />
                        <XAxis
                          dataKey="year"
                          tick={{ fill: cp.tick, fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: cp.tick, fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={58}
                          tickFormatter={(v: number) =>
                            chartMetric === 'accounts' ? formatCompactPt(v) : String(v)
                          }
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: cp.bg,
                            borderColor: cp.border,
                            borderRadius: '10px',
                            color: cp.text,
                            fontSize: '12px',
                          }}
                          formatter={(value: unknown) => [
                            formatNumberPt(Number(value)),
                            chartMetric === 'accounts' ? 'Contas expostas' : 'Incidentes',
                          ]}
                          labelFormatter={(label) => `Ano ${String(label)}`}
                        />
                        <Area
                          type="monotone"
                          dataKey={chartMetric}
                          stroke={cp.stroke}
                          strokeWidth={2.25}
                          fillOpacity={1}
                          fill="url(#oathnetAreaGlow)"
                          activeDot={{ r: 5, fill: cp.stroke, stroke: cp.bg, strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-sm theme-muted">
                      Sem dados disponíveis no momento.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. FULL-BLEED INTERACTIVE KEYPAD SHOWCASE (Matching Screenshot #1) */}
      <KeypadShowcase
        onNavigate={onNavigate}
        totalBreaches={catalog ? catalog.stats.totalBreaches : null}
      />

      {/* 5. "ONDE SEU E-MAIL APARECEU?" + FINGERPRINT + 2×2 EQUAL-HEIGHT BENTO (Matching Screenshot #4) */}
      <section className="cosmic-horizon relative w-full py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-stretch">
            {/* Left column: copy + 2 stats + fingerprint anchored flush bottom */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-8">
              <div className="space-y-4">
                <h2
                  className="text-4xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.05] [text-wrap:balance]"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Onde seu e-mail apareceu?
                </h2>
                <p className="text-sm sm:text-base theme-muted leading-relaxed max-w-sm">
                  Encontre registros de vazamento, contas, perfis e infraestrutura ligados a um
                  e-mail, username ou domínio.
                </p>
                <div className="flex items-center gap-8 pt-2">
                  <div>
                    <p
                      className="text-2xl font-semibold tabular-nums"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {catalog ? `${catalog.stats.totalBreaches}+` : '—'}
                    </p>
                    <p className="text-xs theme-muted mt-0.5">Bases públicas</p>
                  </div>
                  <div>
                    <p
                      className="text-2xl font-semibold tabular-nums"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      24/7
                    </p>
                    <p className="text-xs theme-muted mt-0.5">Consulta ao vivo</p>
                  </div>
                </div>
              </div>

              <div className="w-full max-w-[380px] aspect-[4/3] mx-auto lg:mx-0 flex items-end justify-center mt-auto">
                <img
                  src={fingerprintImg}
                  alt="Digital brilhante representando rastreamento de pegadas digitais"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain object-bottom hero-art-blend select-none pointer-events-none"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
            </div>

            {/* Right 2×2 equal-height Bento cards */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 h-full">
              <BentoCard
                img={bentoRadarImg}
                title="Saiba quando algo mudar"
                description="Monitore e-mails, domínios e usernames salvos na sua lista e reexecute checagens."
                onClick={() => onNavigate('watchlist')}
              />
              <BentoCard
                img={bentoChipImg}
                title="Explore a API"
                description="Consulte os endpoints públicos do VigiaOSINT diretamente pelas suas ferramentas."
                onClick={() => onNavigate('api')}
              />
              <BentoCard
                img={bentoReportsImg}
                title="Gere relatórios claros"
                description="Inspecione dados comprometidos, imprima em PDF ou exporte o catálogo em CSV."
                onClick={() => onNavigate('catalog')}
              />
              <BentoCard
                img={bentoGlobeImg}
                title="Mapeie infraestrutura"
                description="Investigue DNS, SPF/DMARC, RDAP, certificados crt.sh e IPs públicos em segundos."
                onClick={() => onNavigate('domain')}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 6. COMPACT RECENT BREACHES TABLE + 7. RESPONSIBLE RESEARCH STRIP */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16 pb-10 space-y-6">
        <div
          className="rounded-2xl border theme-border overflow-hidden"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          <div
            className="px-6 py-4 border-b flex items-center justify-between gap-4"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Bases indexadas recentemente
              </h2>
              <p className="text-xs theme-muted mt-0.5">
                Clique em uma linha para inspecionar descrição completa e campos comprometidos
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="inline-flex items-center gap-1 text-xs font-medium hover:opacity-100 opacity-85 whitespace-nowrap shrink-0"
              style={{ color: 'var(--text-primary)' }}
            >
              <span>Explorar todas</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr
                  className="border-b text-xs font-medium theme-muted"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <th className="py-3 px-6">Base / Incidente</th>
                  <th className="py-3 px-4 hidden md:table-cell">Campos comprometidos</th>
                  <th className="py-3 px-4 text-right">Registros</th>
                  <th className="py-3 px-6 text-right">Data</th>
                </tr>
              </thead>
              <tbody>
                {loading && recentBreaches.length === 0 ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td className="py-3.5 px-6" colSpan={4}>
                        <div
                          className="h-4 w-full rounded animate-pulse"
                          style={{ backgroundColor: 'var(--bg-elevated)' }}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  recentBreaches.map((b) => (
                    <tr
                      key={b.name}
                      onClick={() => onSelectBreach(b)}
                      className="cursor-pointer transition-colors border-t hover:bg-[var(--bg-surface-hover)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-3.5 px-6">
                        <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                          {b.title}
                        </div>
                        <div className="text-xs font-mono theme-muted mt-0.5">
                          {b.domain || 'domínio não listado'}
                          {b.isSensitive ? ' · sensível' : ''}
                          {!b.isVerified ? ' · não verificado' : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 hidden md:table-cell text-xs theme-muted max-w-md truncate">
                        {b.dataClasses.slice(0, 3).map(translateDataClass).join(' · ')}
                        {b.dataClasses.length > 3 ? ` · +${b.dataClasses.length - 3}` : ''}
                      </td>
                      <td
                        className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {formatNumberPt(b.pwnCount)}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums theme-muted whitespace-nowrap">
                        {formatDatePt(b.breachDate)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Single-row Responsible Research strip (Matching Screenshot #4 bottom) */}
        <div
          className="rounded-2xl border theme-border px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          <div className="flex items-start sm:items-center gap-3">
            <ShieldCheck
              className="w-5 h-5 shrink-0 mt-0.5 sm:mt-0"
              style={{ color: 'var(--accent-lavender)' }}
            />
            <div>
              <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Pesquisa responsável
              </p>
              <p className="text-xs theme-muted">
                Verifique sua própria exposição ou pesquise sempre com autorização.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-5 text-xs font-medium shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="inline-flex items-center gap-1 hover:opacity-100 opacity-85 transition-opacity"
              style={{ color: 'var(--text-primary)' }}
            >
              <span>Bases</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('api')}
              className="inline-flex items-center gap-1 hover:opacity-100 opacity-85 transition-opacity"
              style={{ color: 'var(--text-primary)' }}
            >
              <span>API</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function BentoCard({
  img,
  title,
  description,
  onClick,
}: {
  img: string;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group h-full text-left rounded-2xl border theme-border hover:border-[var(--border-strong)] p-5 sm:p-6 transition-all flex flex-col justify-between gap-5"
      style={{ backgroundColor: 'var(--bg-surface)' }}
    >
      <div className="w-full h-36 sm:h-40 flex items-center justify-center overflow-hidden rounded-xl">
        <img
          src={img}
          alt={title}
          referrerPolicy="no-referrer"
          className="w-36 h-36 sm:w-40 sm:h-40 object-contain bento-art-blend transition-transform duration-200 group-hover:scale-105 select-none"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      </div>
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            {title}
          </h3>
          <ArrowUpRight className="w-4 h-4 theme-muted shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>
        <p className="text-xs sm:text-sm theme-muted mt-1.5 leading-relaxed">{description}</p>
      </div>
    </button>
  );
}
