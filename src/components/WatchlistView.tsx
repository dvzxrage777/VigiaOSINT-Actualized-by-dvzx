import { useState, type FormEvent } from 'react';
import { Trash2, Play, Plus, Download, Clock } from 'lucide-react';
import type { SearchHistoryItem, WatchlistItem } from '../types';
import { detectQueryType, downloadFile, formatDateTimePt } from '../utils/format';

interface WatchlistViewProps {
  watchlist: WatchlistItem[];
  history: SearchHistoryItem[];
  onAddWatchlist: (type: 'email' | 'domain' | 'username' | 'ip', value: string) => void;
  onRemoveWatchlist: (id: string) => void;
  onClearHistory: () => void;
  onRunItem: (type: 'email' | 'domain' | 'username' | 'ip', value: string) => void;
}

const TYPE_LABEL: Record<'email' | 'domain' | 'username' | 'ip', string> = {
  email: 'E-mail',
  domain: 'Domínio',
  ip: 'IP',
  username: 'Username',
};

const STATUS_LABEL: Record<'clean' | 'exposed' | 'info' | 'warning', string> = {
  clean: 'Sem exposição',
  exposed: 'Exposição',
  warning: 'Atenção',
  info: 'Consultado',
};

const STATUS_CLASS: Record<'clean' | 'exposed' | 'info' | 'warning', string> = {
  clean: 'text-emerald-600 dark:text-emerald-400',
  exposed: 'text-red-600 dark:text-red-400',
  warning: 'text-amber-600 dark:text-amber-400',
  info: 'text-slate-500 dark:text-[#8E8EA0]',
};

export function WatchlistView({
  watchlist,
  history,
  onAddWatchlist,
  onRemoveWatchlist,
  onClearHistory,
  onRunItem,
}: WatchlistViewProps) {
  const [input, setInput] = useState('');
  const [tab, setTab] = useState<'watchlist' | 'history'>('watchlist');

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = input.trim();
    if (!cleaned) return;
    onAddWatchlist(detectQueryType(cleaned), cleaned);
    setInput('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#F4F4F7]">
            Monitoramento e histórico
          </h1>
          <p className="text-sm text-slate-500 dark:text-[#8E8EA0] mt-1">
            Salve e-mails, domínios, IPs ou usernames neste navegador para reexecutar verificações
            rapidamente.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadFile(
              JSON.stringify({ watchlist, history }, null, 2),
              'vigiaosint-monitoramento.json',
              'application/json',
            )
          }
          disabled={watchlist.length === 0 && history.length === 0}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors disabled:opacity-40 whitespace-nowrap self-start md:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar JSON</span>
        </button>
      </div>

      {/* Add to Watchlist */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border theme-border theme-surface p-5"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Adicionar e-mail, domínio, IP ou username..."
            aria-label="Novo ativo para monitoramento"
            className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#24242F] bg-slate-50 dark:bg-[#070709] text-slate-900 dark:text-[#F4F4F7] placeholder:text-slate-400"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg theme-btn-accent text-sm font-medium transition-opacity whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Adicionar</span>
          </button>
        </div>
      </form>

      {/* Tabs */}
      <div className="flex items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#14141B]">
          <button
            type="button"
            onClick={() => setTab('watchlist')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'watchlist'
                ? 'theme-surface text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-[#8E8EA0] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Lista salva ({watchlist.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'history'
                ? 'theme-surface text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-[#8E8EA0] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Histórico ({history.length})
          </button>
        </div>

        {tab === 'history' && history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="text-xs text-slate-500 hover:text-red-600 dark:text-[#8E8EA0] dark:hover:text-red-400 transition-colors"
          >
            Limpar histórico
          </button>
        )}
      </div>

      {/* Lists */}
      <div className="rounded-xl border theme-border theme-surface overflow-hidden">
        {tab === 'watchlist' ? (
          watchlist.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900 dark:text-[#F4F4F7]">
                Nenhum ativo monitorado ainda
              </p>
              <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">
                Adicione um e-mail, domínio, IP ou nome de usuário acima ou clique em
                &ldquo;Monitorar&rdquo; em qualquer consulta.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-[#191922]">
              {watchlist.map((item) => (
                <li
                  key={item.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#121218] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#8E8EA0]">
                      <span>{TYPE_LABEL[item.type]}</span>
                      {item.lastStatus && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className={STATUS_CLASS[item.lastStatus]}>
                            {STATUS_LABEL[item.lastStatus]}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDateTimePt(item.lastCheckedAt || item.addedAt)}
                      </span>
                    </div>
                    <p className="font-mono text-sm font-medium text-slate-900 dark:text-[#F4F4F7] mt-1 truncate">
                      {item.value}
                    </p>
                    {item.lastSummary && (
                      <p className="text-xs text-slate-500 dark:text-[#8E8EA0] mt-0.5">
                        {item.lastSummary}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRunItem(item.type, item.value)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" />
                      <span>Consultar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveWatchlist(item.id)}
                      aria-label={`Remover ${item.value}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : history.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <Clock className="w-5 h-5 mx-auto text-slate-400" />
            <p className="text-sm font-medium text-slate-900 dark:text-[#F4F4F7]">
              Seu histórico está vazio
            </p>
            <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">
              As consultas realizadas nesta sessão aparecerão aqui e ficam salvas apenas no seu
              navegador.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-[#191922]">
            {history.map((item) => (
              <li
                key={item.id}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#121218] transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#8E8EA0]">
                    <span>{TYPE_LABEL[item.type]}</span>
                    <span aria-hidden="true">·</span>
                    <span className={STATUS_CLASS[item.status]}>{STATUS_LABEL[item.status]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDateTimePt(item.timestamp)}</span>
                  </div>
                  <p className="font-mono text-sm text-slate-900 dark:text-[#F4F4F7] mt-0.5 truncate">
                    {item.value}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">{item.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRunItem(item.type, item.value)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors whitespace-nowrap self-start sm:self-auto shrink-0"
                >
                  <Play className="w-3 h-3" />
                  <span>Reexecutar</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
