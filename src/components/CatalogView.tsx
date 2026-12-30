import { useMemo, useState } from 'react';
import { Search, Download, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import type { BreachesResponse, BreachRecord } from '../types';
import {
  csvEscape,
  downloadFile,
  formatDatePt,
  formatNumberPt,
  translateDataClass,
} from '../utils/format';

interface CatalogViewProps {
  catalog: BreachesResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSelectBreach: (breach: BreachRecord) => void;
}

const PAGE_SIZE = 25;

export function CatalogView({
  catalog,
  loading,
  error,
  onRefresh,
  onSelectBreach,
}: CatalogViewProps) {
  const [search, setSearch] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'sensitive'>('all');
  const [dataClassFilter, setDataClassFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'date' | 'count' | 'title'>('date');
  const [page, setPage] = useState(1);

  const availableYears = useMemo(() => {
    if (!catalog) return [];
    const years = new Set<string>();
    for (const b of catalog.breaches) {
      if (b.breachDate && /^\d{4}/.test(b.breachDate)) {
        years.add(b.breachDate.slice(0, 4));
      }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [catalog]);

  const availableClasses = useMemo(() => {
    if (!catalog) return [];
    return catalog.stats.topDataClasses.map((d) => d.key);
  }, [catalog]);

  const filtered = useMemo(() => {
    if (!catalog) return [];
    const q = search.trim().toLowerCase();
    return catalog.breaches
      .filter((b) => {
        if (verifiedFilter === 'verified' && !b.isVerified) return false;
        if (verifiedFilter === 'sensitive' && !b.isSensitive) return false;
        if (yearFilter !== 'all' && !b.breachDate.startsWith(yearFilter)) return false;
        if (dataClassFilter !== 'all' && !b.dataClasses.includes(dataClassFilter)) return false;
        if (q) {
          const hay = `${b.title} ${b.name} ${b.domain} ${b.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'count') return b.pwnCount - a.pwnCount;
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return b.breachDate.localeCompare(a.breachDate);
      });
  }, [catalog, search, verifiedFilter, yearFilter, dataClassFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleExportCsv = () => {
    const header = ['Titulo', 'Dominio', 'Data', 'Contas', 'Verificado', 'Sensivel', 'Dados'];
    const rows = filtered.map((b) =>
      [
        b.title,
        b.domain,
        b.breachDate,
        b.pwnCount,
        b.isVerified ? 'Sim' : 'Nao',
        b.isSensitive ? 'Sim' : 'Nao',
        b.dataClasses.map(translateDataClass).join('; '),
      ]
        .map(csvEscape)
        .join(','),
    );
    downloadFile([header.join(','), ...rows].join('\n'), 'vigiaosint-vazamentos.csv', 'text/csv;charset=utf-8');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#F4F4F7]">
            Catálogo de vazamentos
          </h1>
          <p className="text-sm text-slate-500 dark:text-[#8E8EA0] mt-1">
            Base histórica pública sincronizada em tempo real via Have I Been Pwned API.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg theme-btn-accent transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {error && !catalog && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 px-5 py-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="rounded-xl border theme-border theme-surface p-4 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nome, domínio ou descrição..."
              aria-label="Filtrar vazamentos"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24242F] bg-slate-50 dark:bg-[#070709] text-slate-900 dark:text-[#F4F4F7] placeholder:text-slate-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={dataClassFilter}
              onChange={(e) => {
                setDataClassFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por tipo de dado"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24242F] bg-slate-50 dark:bg-[#070709] text-slate-700 dark:text-slate-200"
            >
              <option value="all">Todos os tipos de dado</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {translateDataClass(cls)}
                </option>
              ))}
            </select>

            <select
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por ano"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24242F] bg-slate-50 dark:bg-[#070709] text-slate-700 dark:text-slate-200"
            >
              <option value="all">Todos os anos</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'date' | 'count' | 'title')}
              aria-label="Ordenar por"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24242F] bg-slate-50 dark:bg-[#070709] text-slate-700 dark:text-slate-200"
            >
              <option value="date">Mais recentes</option>
              <option value="count">Mais contas afetadas</option>
              <option value="title">Ordem alfabética</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-[#191922]">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#14141B] self-start">
            {(
              [
                ['all', 'Todos'],
                ['verified', 'Verificados'],
                ['sensitive', 'Sensíveis'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setVerifiedFilter(key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  verifiedFilter === key
                    ? 'theme-surface text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-[#8E8EA0] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <p className="text-xs text-slate-500 dark:text-[#8E8EA0] tabular-nums">
            Exibindo <strong className="text-slate-900 dark:text-[#F4F4F7]">{formatNumberPt(filtered.length)}</strong>{' '}
            {filtered.length === 1 ? 'incidente' : 'incidentes'}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border theme-border theme-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b theme-border text-xs font-medium text-slate-500 dark:text-[#8E8EA0]">
                <th className="py-3 px-6">Incidente</th>
                <th className="py-3 px-4 hidden lg:table-cell">Dados comprometidos</th>
                <th className="py-3 px-4 hidden sm:table-cell">Status</th>
                <th className="py-3 px-4 text-right">Contas</th>
                <th className="py-3 px-6 text-right">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#191922]">
              {loading && pageItems.length === 0 ? (
                Array.from({ length: 10 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={5} className="py-3.5 px-6">
                      <div className="h-4 w-full rounded bg-slate-100 dark:bg-[#14141B] animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 px-6 text-center text-sm text-slate-500 dark:text-[#8E8EA0]">
                    Nenhum incidente encontrado para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                pageItems.map((b) => (
                  <tr
                    key={b.name}
                    onClick={() => onSelectBreach(b)}
                    className="hover:bg-slate-50 dark:hover:bg-[#121218] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-900 dark:text-[#F4F4F7]">
                        {b.title}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-[#8E8EA0] mt-0.5">
                        {b.domain || 'sem domínio'}
                      </div>
                    </td>
                    <td className="py-3 px-4 hidden lg:table-cell text-xs text-slate-600 dark:text-slate-300 max-w-md truncate">
                      {b.dataClasses.slice(0, 4).map(translateDataClass).join(' · ')}
                      {b.dataClasses.length > 4 ? ` · +${b.dataClasses.length - 4}` : ''}
                    </td>
                    <td className="py-3 px-4 hidden sm:table-cell text-xs whitespace-nowrap">
                      <span
                        className={
                          b.isVerified
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {b.isVerified ? 'Verificado' : 'Não verificado'}
                      </span>
                      {b.isSensitive && (
                        <span className="text-red-600 dark:text-red-400"> · Sensível</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7] whitespace-nowrap">
                      {formatNumberPt(b.pwnCount)}
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-500 dark:text-[#8E8EA0] whitespace-nowrap">
                      {formatDatePt(b.breachDate)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-6 py-3.5 border-t theme-border flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500 dark:text-[#8E8EA0] tabular-nums">
            Página {safePage} de {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] disabled:opacity-40 transition-colors"
            >
              <span>Próxima</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
