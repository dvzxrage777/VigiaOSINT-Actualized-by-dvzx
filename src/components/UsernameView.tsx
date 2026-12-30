import { useEffect, useState, type FormEvent } from 'react';
import { authFetch } from '../utils/authFetch';
import {
  Search,
  Loader2,
  ExternalLink,
  BookmarkPlus,
  BookmarkCheck,
  CheckCircle2,
  MinusCircle,
  HelpCircle,
} from 'lucide-react';
import type { SearchHistoryItem, UsernameCheckResponse } from '../types';
import { formatDatePt, safeExternalHref } from '../utils/format';
import { EntityGraph, type CorrelationNode } from './EntityGraph';

interface UsernameViewProps {
  initialQuery?: string;
  onConsumeInitialQuery?: () => void;
  onRecordHistory: (item: Omit<SearchHistoryItem, 'id' | 'timestamp'>) => void;
  onToggleWatchlist: (
    type: 'username',
    value: string,
    summary?: string,
    status?: 'clean' | 'exposed' | 'info' | 'warning',
  ) => void;
  isWatched: (type: 'username', value: string) => boolean;
}

export function UsernameView({
  initialQuery,
  onConsumeInitialQuery,
  onRecordHistory,
  onToggleWatchlist,
  isWatched,
}: UsernameViewProps) {
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UsernameCheckResponse | null>(null);

  const runSearch = async (target: string) => {
    const cleaned = target.trim().replace(/^@/, '');
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/username-check?username=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Falha ao buscar nome de usuário.');
        setResult(null);
        return;
      }
      const typed = data as UsernameCheckResponse;
      setResult(typed);
      onRecordHistory({
        type: 'username',
        value: typed.username,
        summary: `${typed.foundCount} de ${typed.checkedCount} perfis encontrados`,
        status: typed.foundCount > 0 ? 'info' : 'clean',
      });
    } catch {
      setError('Erro de conexão ao consultar as plataformas públicas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      setUsername(initialQuery);
      void runSearch(initialQuery);
      onConsumeInitialQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(username);
  };

  const watched = result ? isWatched('username', result.username) : false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#F4F4F7]">
          Busca de nome de usuário
        </h1>
        <p className="text-sm text-slate-500 dark:text-[#8E8EA0] mt-1">
          Verifique a presença pública de um identificador em APIs abertas (GitHub, GitLab, Dev.to,
          Hacker News, Keybase e Reddit).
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
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ex.: torvalds"
              aria-label="Nome de usuário"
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
                <span>Verificando</span>
              </>
            ) : (
              <span>Buscar perfis</span>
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
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F4F4F7]">
                <span className="font-mono">@{result.username}</span> — {result.foundCount} de{' '}
                {result.checkedCount} perfis encontrados
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                onToggleWatchlist(
                  'username',
                  result.username,
                  `${result.foundCount}/${result.checkedCount} plataformas`,
                  'info',
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors self-start sm:self-auto whitespace-nowrap"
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
          </div>

          {/* Interactive Correlation Map for Found Profiles */}
          {(() => {
            const nodes: CorrelationNode[] = result.results
              .filter((r) => r.status === 'found')
              .map((r) => ({
                id: `profile-${r.platform}`,
                label: r.platform,
                kind: 'profile' as const,
              }));
            return (
              <EntityGraph
                centerLabel={`@${result.username}`}
                centerKind="Identificador"
                nodes={nodes}
                title="Perfis correlacionados"
              />
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {result.results.map((item) => {
              const safeHref = safeExternalHref(item.profileUrl);
              return (
                <div
                  key={item.platform}
                  className="rounded-xl border theme-border theme-surface p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">{item.category}</p>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-[#F4F4F7] mt-0.5">
                          {item.platform}
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${
                          item.status === 'found'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : item.status === 'not_found'
                              ? 'text-slate-500 dark:text-[#8E8EA0]'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.status === 'found' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Encontrado</span>
                          </>
                        ) : item.status === 'not_found' ? (
                          <>
                            <MinusCircle className="w-3.5 h-3.5" />
                            <span>Não encontrado</span>
                          </>
                        ) : (
                          <>
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>Inconclusivo</span>
                          </>
                        )}
                      </span>
                    </div>

                    {item.status === 'found' && (
                      <div className="mt-3 space-y-1.5">
                        {item.displayName && (
                          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                            {item.displayName}
                          </p>
                        )}
                        {item.bio && (
                          <p className="text-xs text-slate-500 dark:text-[#8E8EA0] line-clamp-2">
                            {item.bio}
                          </p>
                        )}
                        <p className="text-xs font-mono text-slate-500 dark:text-[#71717A]">
                          {[
                            item.metricsLabel,
                            item.createdAt ? `desde ${formatDatePt(item.createdAt)}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    )}
                  </div>

                  {item.status === 'found' && safeHref ? (
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline w-fit"
                    >
                      <span>Abrir perfil público</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <span className="text-xs text-slate-400 dark:text-[#71717A]">
                      {item.status === 'not_found'
                        ? 'Nenhuma conta pública registrada'
                        : 'A plataforma limitou a consulta automática'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
