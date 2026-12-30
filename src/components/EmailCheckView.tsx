import { useEffect, useState, type FormEvent } from 'react';
import { authFetch } from '../utils/authFetch';
import {
  Search,
  ShieldCheck,
  AlertTriangle,
  Info,
  BookmarkPlus,
  BookmarkCheck,
  Download,
  Loader2,
  Globe,
} from 'lucide-react';
import type { BreachRecord, EmailCheckResponse, SearchHistoryItem } from '../types';
import {
  downloadFile,
  formatDatePt,
  formatDateTimePt,
  formatNumberPt,
  translateDataClass,
} from '../utils/format';
import { EntityGraph, type CorrelationNode } from './EntityGraph';

interface EmailCheckViewProps {
  initialQuery?: string;
  onConsumeInitialQuery?: () => void;
  onRecordHistory: (item: Omit<SearchHistoryItem, 'id' | 'timestamp'>) => void;
  onToggleWatchlist: (
    type: 'email',
    value: string,
    summary?: string,
    status?: 'clean' | 'exposed' | 'info' | 'warning',
  ) => void;
  isWatched: (type: 'email', value: string) => boolean;
  onSelectBreach: (breach: BreachRecord) => void;
  onInvestigateDomain: (domain: string) => void;
}

export function EmailCheckView({
  initialQuery,
  onConsumeInitialQuery,
  onRecordHistory,
  onToggleWatchlist,
  isWatched,
  onSelectBreach,
  onInvestigateDomain,
}: EmailCheckViewProps) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EmailCheckResponse | null>(null);

  const runCheck = async (target: string) => {
    const cleaned = target.trim().toLowerCase();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/check-email?email=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Falha ao consultar o e-mail.');
        setResult(null);
        return;
      }
      const typed = data as EmailCheckResponse;
      setResult(typed);
      onRecordHistory({
        type: 'email',
        value: typed.email,
        summary:
          typed.status === 'exposed'
            ? `${typed.breachCount} ${typed.breachCount === 1 ? 'vazamento' : 'vazamentos'} encontrados`
            : typed.status === 'clean'
              ? 'Nenhuma exposição encontrada'
              : 'Consulta indisponível',
        status:
          typed.status === 'exposed'
            ? 'exposed'
            : typed.status === 'clean'
              ? 'clean'
              : 'warning',
      });
    } catch {
      setError('Erro de conexão ao consultar o servidor.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      setEmail(initialQuery);
      void runCheck(initialQuery);
      onConsumeInitialQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runCheck(email);
  };

  const handleExport = () => {
    if (!result) return;
    downloadFile(
      JSON.stringify(result, null, 2),
      `vigiaosint-email-${result.email.replace(/[^a-z0-9]/gi, '_')}.json`,
      'application/json',
    );
  };

  const watched = result ? isWatched('email', result.email) : false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#F4F4F7]">
          Consulta de e-mail
        </h1>
        <p className="text-sm text-slate-500 dark:text-[#8E8EA0] mt-1">
          Verifique se um endereço apareceu em vazamentos públicos conhecidos e inspecione os
          servidores de e-mail (MX) do domínio.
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
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@empresa.com.br"
              aria-label="Endereço de e-mail"
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#24242F] bg-slate-50 dark:bg-[#070709] text-slate-900 dark:text-[#F4F4F7] placeholder:text-slate-400"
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
              <span>Verificar e-mail</span>
            )}
          </button>
        </div>
        <p className="mt-2.5 text-xs text-slate-500 dark:text-[#8E8EA0]">
          O endereço consultado não é armazenado em servidor — apenas encaminhado para bases públicas
          de inteligência de vazamentos (XposedOrNot + Have I Been Pwned).
        </p>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 px-5 py-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border theme-border theme-surface p-6 space-y-4">
          <div className="h-6 w-56 rounded bg-slate-100 dark:bg-[#14141B] animate-pulse" />
          <div className="h-4 w-80 rounded bg-slate-100 dark:bg-[#14141B] animate-pulse" />
          <div className="h-24 w-full rounded bg-slate-100 dark:bg-[#14141B] animate-pulse" />
        </div>
      )}

      {!loading && result && (
        <div className="space-y-6">
          {/* Summary Status Panel */}
          <div className="rounded-xl border theme-border theme-surface p-6">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                {result.status === 'exposed' ? (
                  <AlertTriangle className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
                ) : result.status === 'clean' ? (
                  <ShieldCheck className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F4F4F7]">
                    {result.status === 'exposed'
                      ? `${result.breachCount} ${result.breachCount === 1 ? 'exposição detectada' : 'exposições detectadas'}`
                      : result.status === 'clean'
                        ? 'Nenhum vazamento público encontrado'
                        : 'Consulta temporariamente indisponível'}
                  </h2>
                  <p className="text-sm font-mono text-slate-500 dark:text-[#8E8EA0] mt-0.5 break-all">
                    {result.email}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#8E8EA0] mt-2">
                    {result.message ||
                      `Verificado em ${formatDateTimePt(result.checkedAt)} · Fonte: ${result.source}`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onToggleWatchlist(
                      'email',
                      result.email,
                      result.status === 'exposed'
                        ? `${result.breachCount} vazamento(s)`
                        : result.status === 'clean'
                          ? 'Sem exposição'
                          : 'Indisponível',
                      result.status === 'exposed'
                        ? 'exposed'
                        : result.status === 'clean'
                          ? 'clean'
                          : 'warning',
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
                  onClick={() => onInvestigateDomain(result.domain)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Analisar domínio</span>
                </button>
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar JSON</span>
                </button>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t theme-border grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">Vazamentos</p>
                <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7] mt-1">
                  {formatNumberPt(result.breachCount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">Tipos de dados expostos</p>
                <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7] mt-1">
                  {formatNumberPt(result.exposedDataTypes.length)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">Pastes públicos</p>
                <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7] mt-1">
                  {formatNumberPt(result.pasteCount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">Servidor de e-mail (MX)</p>
                <p className="text-sm font-medium mt-1.5 text-slate-900 dark:text-[#F4F4F7]">
                  {result.hasMailServer
                    ? `Ativo (${result.mxRecords.length})`
                    : 'Sem registro MX'}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Entity Correlation Map */}
          {(() => {
            const nodes: CorrelationNode[] = [
              {
                id: `domain-${result.domain}`,
                label: result.domain,
                kind: 'domain',
                onClick: () => onInvestigateDomain(result.domain),
              },
              ...result.breaches.slice(0, 6).map((b) => ({
                id: `breach-${b.name}`,
                label: b.title,
                kind: 'breach' as const,
                onClick: () =>
                  onSelectBreach({
                    name: b.name,
                    title: b.title,
                    domain: b.domain || '',
                    breachDate: b.breachDate || '',
                    addedDate: '',
                    modifiedDate: '',
                    pwnCount: b.pwnCount || 0,
                    description: b.description || '',
                    dataClasses: b.dataClasses,
                    isVerified: Boolean(b.isVerified),
                    isFabricated: false,
                    isSensitive: Boolean(b.isSensitive),
                    isRetired: false,
                    isSpamList: false,
                    isMalware: false,
                    isStealerLog: false,
                    logoPath: '',
                  }),
              })),
              ...result.mxRecords.slice(0, 3).map((mx) => ({
                id: `mx-${mx.exchange}`,
                label: mx.exchange,
                kind: 'mx' as const,
              })),
            ];
            return (
              <EntityGraph
                centerLabel={result.email}
                centerKind="E-mail analisado"
                nodes={nodes}
              />
            );
          })()}

          {/* Exposed Data Classes */}
          {result.exposedDataTypes.length > 0 && (
            <div className="rounded-xl border theme-border theme-surface p-6">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                Categorias de dados identificadas
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {result.exposedDataTypes.map(translateDataClass).join(' · ')}
              </p>
            </div>
          )}

          {/* Breach Matches Table */}
          {result.breaches.length > 0 && (
            <div className="rounded-xl border theme-border theme-surface overflow-hidden">
              <div className="px-6 py-4 border-b theme-border">
                <h3 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F7]">
                  Incidentes associados
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b theme-border text-xs font-medium text-slate-500 dark:text-[#8E8EA0]">
                      <th className="py-3 px-6">Serviço</th>
                      <th className="py-3 px-4 hidden md:table-cell">Dados expostos</th>
                      <th className="py-3 px-4 text-right">Contas no incidente</th>
                      <th className="py-3 px-6 text-right">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#191922]">
                    {result.breaches.map((b) => (
                      <tr
                        key={b.name}
                        onClick={() =>
                          onSelectBreach({
                            name: b.name,
                            title: b.title,
                            domain: b.domain || '',
                            breachDate: b.breachDate || '',
                            addedDate: '',
                            modifiedDate: '',
                            pwnCount: b.pwnCount || 0,
                            description: b.description || '',
                            dataClasses: b.dataClasses,
                            isVerified: Boolean(b.isVerified),
                            isFabricated: false,
                            isSensitive: Boolean(b.isSensitive),
                            isRetired: false,
                            isSpamList: false,
                            isMalware: false,
                            isStealerLog: false,
                            logoPath: '',
                          })
                        }
                        className="hover:bg-slate-50 dark:hover:bg-[#121218] cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-6">
                          <div className="font-medium text-slate-900 dark:text-[#F4F4F7]">
                            {b.title}
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-[#8E8EA0] mt-0.5">
                            {b.domain || b.industry || 'fonte pública'}
                          </div>
                        </td>
                        <td className="py-3 px-4 hidden md:table-cell text-xs text-slate-600 dark:text-slate-300 max-w-md truncate">
                          {b.dataClasses.length > 0
                            ? b.dataClasses.slice(0, 3).map(translateDataClass).join(' · ')
                            : 'Não especificado'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7] whitespace-nowrap">
                          {b.pwnCount ? formatNumberPt(b.pwnCount) : '—'}
                        </td>
                        <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-500 dark:text-[#8E8EA0] whitespace-nowrap">
                          {formatDatePt(b.breachDate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MX Records */}
          {result.mxRecords.length > 0 && (
            <div className="rounded-xl border theme-border theme-surface p-6">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F7] mb-3">
                Servidores de e-mail (MX) de {result.domain}
              </h3>
              <ul className="divide-y divide-slate-100 dark:divide-[#191922] text-sm">
                {result.mxRecords.map((mx) => (
                  <li key={`${mx.priority}-${mx.exchange}`} className="py-2 flex items-center justify-between gap-4">
                    <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                      {mx.exchange}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#8E8EA0] shrink-0">
                      Prioridade {mx.priority}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
