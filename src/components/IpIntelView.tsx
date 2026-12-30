import { useEffect, useState, type FormEvent } from 'react';
import { authFetch } from '../utils/authFetch';
import { Search, Loader2, BookmarkPlus, BookmarkCheck, Download } from 'lucide-react';
import type { IpIntelResponse, SearchHistoryItem } from '../types';
import { downloadFile, formatDateTimePt } from '../utils/format';

interface IpIntelViewProps {
  initialQuery?: string;
  onConsumeInitialQuery?: () => void;
  onRecordHistory: (item: Omit<SearchHistoryItem, 'id' | 'timestamp'>) => void;
  onToggleWatchlist: (
    type: 'ip',
    value: string,
    summary?: string,
    status?: 'clean' | 'exposed' | 'info' | 'warning',
  ) => void;
  isWatched: (type: 'ip', value: string) => boolean;
}

export function IpIntelView({
  initialQuery,
  onConsumeInitialQuery,
  onRecordHistory,
  onToggleWatchlist,
  isWatched,
}: IpIntelViewProps) {
  const [ip, setIp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<IpIntelResponse | null>(null);

  const runLookup = async (target: string) => {
    const cleaned = target.trim();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/ip-intel?ip=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Falha ao consultar o endereço IP.');
        setResult(null);
        return;
      }
      const typed = data as IpIntelResponse;
      setResult(typed);
      onRecordHistory({
        type: 'ip',
        value: typed.ip,
        summary: [typed.city, typed.country, typed.org || typed.isp].filter(Boolean).join(' · ') || 'IP analisado',
        status: 'info',
      });
    } catch {
      setError('Erro de conexão ao consultar dados do IP.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      setIp(initialQuery);
      void runLookup(initialQuery);
      onConsumeInitialQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runLookup(ip);
  };

  const watched = result ? isWatched('ip', result.ip) : false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#F4F4F7]">
          Inteligência de endereço IP
        </h1>
        <p className="text-sm text-slate-500 dark:text-[#8E8EA0] mt-1">
          Obtenha ASN, organização, provedor, localização aproximada e DNS reverso (PTR) de IPs
          públicos IPv4 ou IPv6.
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
              value={ip}
              onChange={(e) => setIp(e.target.value)}
              placeholder="ex.: 1.1.1.1 ou 8.8.8.8"
              aria-label="Endereço IP público"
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
                <span>Consultando</span>
              </>
            ) : (
              <span>Consultar IP</span>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 px-5 py-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {!loading && result && (
        <div className="rounded-xl border theme-border theme-surface p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">
                IPv{result.version} público · Consultado em {formatDateTimePt(result.checkedAt)}
              </p>
              <h2 className="text-2xl font-mono font-semibold text-slate-900 dark:text-[#F4F4F7] mt-1">
                {result.ip}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onToggleWatchlist(
                    'ip',
                    result.ip,
                    [result.city, result.country, result.org].filter(Boolean).join(' · '),
                    'info',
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
                    `vigiaosint-ip-${result.ip.replace(/[:.]/g, '-')}.json`,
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

          <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5 pt-5 border-t theme-border text-sm">
            <InfoField
              label="País"
              value={
                result.country
                  ? `${result.flagEmoji ? `${result.flagEmoji} ` : ''}${result.country} (${result.countryCode || '—'})`
                  : '—'
              }
            />
            <InfoField label="Região / Estado" value={result.region || '—'} />
            <InfoField label="Cidade" value={result.city || '—'} />
            <InfoField label="ASN" value={result.asn ? `AS${result.asn}` : '—'} mono />
            <InfoField label="Organização" value={result.org || '—'} />
            <InfoField label="Provedor (ISP)" value={result.isp || '—'} />
            <InfoField label="Fuso horário" value={result.timezone || '—'} mono />
            <InfoField
              label="Coordenadas aproximadas"
              value={
                result.latitude !== null && result.longitude !== null
                  ? `${result.latitude.toFixed(4)}, ${result.longitude.toFixed(4)}`
                  : '—'
              }
              mono
            />
            <InfoField label="Domínio de rede" value={result.domain || '—'} mono />
          </dl>

          <div className="pt-5 border-t theme-border">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F7] mb-2">
              DNS Reverso (PTR)
            </h3>
            {result.reverseDns.length > 0 ? (
              <ul className="space-y-1 text-sm font-mono text-slate-700 dark:text-slate-300">
                {result.reverseDns.map((ptr) => (
                  <li key={ptr}>{ptr}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-[#8E8EA0]">
                Nenhum registro PTR encontrado para este endereço.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function InfoField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-slate-500 dark:text-[#8E8EA0]">{label}</dt>
      <dd
        className={`mt-1 font-medium text-slate-900 dark:text-[#F4F4F7] break-words ${
          mono ? 'font-mono text-[13px] tabular-nums' : ''
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
