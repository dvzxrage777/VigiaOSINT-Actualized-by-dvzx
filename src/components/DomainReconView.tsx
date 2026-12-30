import { useEffect, useState, type FormEvent } from 'react';
import { authFetch } from '../utils/authFetch';
import {
  Search,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  BookmarkPlus,
  BookmarkCheck,
  Download,
} from 'lucide-react';
import type { BreachRecord, DomainReconResponse, SearchHistoryItem } from '../types';
import { downloadFile, formatDatePt, formatNumberPt } from '../utils/format';
import { EntityGraph, type CorrelationNode } from './EntityGraph';

interface DomainReconViewProps {
  initialQuery?: string;
  onConsumeInitialQuery?: () => void;
  onRecordHistory: (item: Omit<SearchHistoryItem, 'id' | 'timestamp'>) => void;
  onToggleWatchlist: (
    type: 'domain',
    value: string,
    summary?: string,
    status?: 'clean' | 'exposed' | 'info' | 'warning',
  ) => void;
  isWatched: (type: 'domain', value: string) => boolean;
  onSelectBreach: (breach: BreachRecord) => void;
}

export function DomainReconView({
  initialQuery,
  onConsumeInitialQuery,
  onRecordHistory,
  onToggleWatchlist,
  isWatched,
  onSelectBreach,
}: DomainReconViewProps) {
  const [domain, setDomain] = useState('');
  const [subFilter, setSubFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DomainReconResponse | null>(null);

  const runRecon = async (target: string) => {
    const cleaned = target.trim();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    setSubFilter('');
    try {
      const res = await authFetch(`/api/domain-recon?domain=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Falha ao analisar o domínio.');
        setResult(null);
        return;
      }
      const typed = data as DomainReconResponse;
      setResult(typed);
      onRecordHistory({
        type: 'domain',
        value: typed.domain,
        summary: `${typed.subdomains.length} subdomínios · ${typed.breaches.length} vazamento(s)`,
        status: typed.breaches.length > 0 ? 'exposed' : 'info',
      });
    } catch {
      setError('Erro de conexão ao consultar dados do domínio.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      setDomain(initialQuery);
      void runRecon(initialQuery);
      onConsumeInitialQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runRecon(domain);
  };

  const filteredSubs = result
    ? result.subdomains.filter((s) =>
        subFilter.trim() ? s.includes(subFilter.trim().toLowerCase()) : true,
      )
    : [];

  const watched = result ? isWatched('domain', result.domain) : false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#F4F4F7]">
          Reconhecimento de domínio
        </h1>
        <p className="text-sm text-slate-500 dark:text-[#8E8EA0] mt-1">
          Inspecione registros DNS, postura de segurança de e-mail (SPF/DMARC), RDAP, subdomínios
          via Certificate Transparency e incidentes históricos do domínio.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border theme-border theme-surface p-5"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              required
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="ex.: cloudflare.com, adobe.com"
              aria-label="Domínio público"
              className="w-full pl-10 pr-4 py-2.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24242F] bg-slate-50 dark:bg-[#070709] text-slate-900 dark:text-[#F4F4F7] placeholder:text-slate-400"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg theme-btn-accent text-sm font-medium transition-opacity disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analisando</span>
              </>
            ) : (
              <span>Analisar domínio</span>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 px-5 py-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-36 rounded-xl border theme-border theme-surface p-6 animate-pulse"
            />
          ))}
        </div>
      )}

      {!loading && result && (
        <div className="space-y-6">
          {/* Header summary */}
          <div className="rounded-xl border theme-border theme-surface p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold font-mono text-slate-900 dark:text-[#F4F4F7]">
                  {result.domain}
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#8E8EA0] mt-1">
                  {result.rdap.registrar ? `Registrador: ${result.rdap.registrar} · ` : ''}
                  {result.rdap.registeredAt ? `Criado em ${formatDatePt(result.rdap.registeredAt)}` : 'Dados RDAP parciais'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onToggleWatchlist(
                      'domain',
                      result.domain,
                      `${result.subdomains.length} subdomínio(s) · ${result.breaches.length} vazamento(s)`,
                      result.breaches.length > 0 ? 'exposed' : 'info',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors whitespace-nowrap"
                >
                  {watched ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5 text-blue-500" />
                      <span>Monitorado</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Monitorar</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      JSON.stringify(result, null, 2),
                      `vigiaosint-domain-${result.domain}.json`,
                      'application/json',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar JSON</span>
                </button>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t theme-border grid grid-cols-2 lg:grid-cols-4 gap-4">
              <SecurityCheckStat
                label="Política SPF"
                ok={result.emailSecurity.hasSpf}
                value={result.emailSecurity.hasSpf ? 'Configurado' : 'Ausente'}
              />
              <SecurityCheckStat
                label="Política DMARC"
                ok={result.emailSecurity.hasDmarc}
                value={
                  result.emailSecurity.hasDmarc
                    ? `Ativo (p=${result.emailSecurity.dmarcPolicy || '—'})`
                    : 'Ausente'
                }
              />
              <div>
                <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">Subdomínios (CT)</p>
                <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7] mt-1">
                  {formatNumberPt(result.subdomains.length)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">Vazamentos no catálogo</p>
                <p
                  className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
                    result.breaches.length > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatNumberPt(result.breaches.length)}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Entity Correlation Map */}
          {(() => {
            const nodes: CorrelationNode[] = [
              ...result.breaches.slice(0, 4).map((b) => ({
                id: `breach-${b.name}`,
                label: b.title,
                kind: 'breach' as const,
                onClick: () => onSelectBreach(b),
              })),
              ...result.dns.a.slice(0, 2).map((a) => ({
                id: `ip-${a.value}`,
                label: a.value,
                kind: 'network' as const,
              })),
              ...result.dns.mx.slice(0, 2).map((m) => ({
                id: `mx-${m.exchange}`,
                label: m.exchange,
                kind: 'mx' as const,
              })),
              ...result.subdomains.slice(0, 4).map((sub) => ({
                id: `sub-${sub}`,
                label: sub,
                kind: 'subdomain' as const,
              })),
            ];
            return (
              <EntityGraph
                centerLabel={result.domain}
                centerKind="Domínio analisado"
                nodes={nodes}
              />
            );
          })()}

          {/* Breaches matching domain */}
          {result.breaches.length > 0 && (
            <div className="rounded-xl border theme-border theme-surface overflow-hidden">
              <div className="px-6 py-4 border-b theme-border">
                <h3 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F7]">
                  Incidentes registrados para este domínio
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-[#191922]">
                {result.breaches.map((b) => (
                  <button
                    key={b.name}
                    type="button"
                    onClick={() => onSelectBreach(b)}
                    className="w-full px-6 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#121218] transition-colors"
                  >
                    <div>
                      <p className="font-medium text-sm text-slate-900 dark:text-[#F4F4F7]">
                        {b.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#8E8EA0] mt-0.5 font-mono">
                        {b.domain} · {formatDatePt(b.breachDate)}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-sm text-slate-700 dark:text-slate-200 shrink-0">
                      {formatNumberPt(b.pwnCount)} contas
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DNS + RDAP Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border theme-border theme-surface p-6 space-y-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F7]">
                Registros DNS
              </h3>
              <DnsGroup title="Endereços A (IPv4)" values={result.dns.a.map((r) => r.value)} />
              <DnsGroup title="Endereços AAAA (IPv6)" values={result.dns.aaaa.map((r) => r.value)} />
              <DnsGroup
                title="Servidores MX"
                values={result.dns.mx.map((m) => `${m.priority} ${m.exchange}`)}
              />
              <DnsGroup title="Servidores de Nome (NS)" values={result.dns.ns.map((r) => r.value)} />
              {result.emailSecurity.spfRecord && (
                <DnsGroup title="SPF" values={[result.emailSecurity.spfRecord]} />
              )}
              {result.emailSecurity.dmarcRecord && (
                <DnsGroup title="DMARC" values={[result.emailSecurity.dmarcRecord]} />
              )}
            </div>

            <div className="space-y-6">
              <div className="rounded-xl border theme-border theme-surface p-6">
                <h3 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F7] mb-4">
                  Registro RDAP / WHOIS
                </h3>
                {result.rdap.available ? (
                  <dl className="space-y-3 text-sm">
                    <div className="flex justify-between gap-4 border-b border-slate-100 dark:border-[#191922] pb-2">
                      <dt className="text-slate-500 dark:text-[#8E8EA0]">Registrador</dt>
                      <dd className="text-right font-medium text-slate-900 dark:text-[#F4F4F7]">
                        {result.rdap.registrar || 'Não divulgado'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 border-b border-slate-100 dark:border-[#191922] pb-2">
                      <dt className="text-slate-500 dark:text-[#8E8EA0]">Criação</dt>
                      <dd className="font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7]">
                        {formatDatePt(result.rdap.registeredAt)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 border-b border-slate-100 dark:border-[#191922] pb-2">
                      <dt className="text-slate-500 dark:text-[#8E8EA0]">Expiração</dt>
                      <dd className="font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7]">
                        {formatDatePt(result.rdap.expiresAt)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 border-b border-slate-100 dark:border-[#191922] pb-2">
                      <dt className="text-slate-500 dark:text-[#8E8EA0]">Última atualização</dt>
                      <dd className="font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7]">
                        {formatDatePt(result.rdap.updatedAt)}
                      </dd>
                    </div>
                    {result.rdap.status.length > 0 && (
                      <div>
                        <dt className="text-slate-500 dark:text-[#8E8EA0] mb-1">Status EPP</dt>
                        <dd className="text-xs font-mono text-slate-700 dark:text-slate-300 leading-relaxed">
                          {result.rdap.status.join(' · ')}
                        </dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-[#8E8EA0]">
                    O servidor RDAP deste TLD não retornou dados públicos para este domínio.
                  </p>
                )}
              </div>

              <div className="rounded-xl border theme-border theme-surface p-6">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F7]">
                    Subdomínios encontrados ({filteredSubs.length})
                  </h3>
                </div>
                {result.subdomains.length > 0 ? (
                  <>
                    <input
                      type="text"
                      value={subFilter}
                      onChange={(e) => setSubFilter(e.target.value)}
                      placeholder="Filtrar subdomínios..."
                      className="w-full mb-3 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#24242F] bg-slate-50 dark:bg-[#070709] text-slate-900 dark:text-[#F4F4F7]"
                    />
                    <ul className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-[#191922] text-xs font-mono">
                      {filteredSubs.map((sub) => (
                        <li key={sub} className="py-2 text-slate-700 dark:text-slate-300 break-all">
                          {sub}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-[#8E8EA0]">
                    {result.subdomainsSourceAvailable
                      ? 'Nenhum subdomínio adicional encontrado nos certificados públicos.'
                      : 'A fonte crt.sh está momentaneamente sobrecarregada; tente novamente em instantes.'}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SecurityCheckStat({
  label,
  ok,
  value,
}: {
  label: string;
  ok: boolean;
  value: string;
}) {
  return (
    <div>
      <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">{label}</p>
      <p
        className={`inline-flex items-center gap-1.5 text-sm font-medium mt-1.5 ${
          ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
        }`}
      >
        {ok ? <ShieldCheck className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
        <span>{value}</span>
      </p>
    </div>
  );
}

function DnsGroup({ title, values }: { title: string; values: string[] }) {
  return (
    <div>
      <h4 className="text-xs font-medium text-slate-500 dark:text-[#8E8EA0] mb-1.5">{title}</h4>
      {values.length > 0 ? (
        <ul className="space-y-1 text-xs font-mono text-slate-800 dark:text-slate-200 break-all">
          {values.map((v, idx) => (
            <li
              key={`${v}-${idx}`}
              className="py-1.5 px-2.5 rounded-md bg-slate-50 dark:bg-[#070709] border border-slate-100 dark:border-[#191922]"
            >
              {v}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-400 dark:text-[#71717A]">Nenhum registro retornado.</p>
      )}
    </div>
  );
}
