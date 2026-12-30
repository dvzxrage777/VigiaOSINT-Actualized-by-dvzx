import { X, Globe, ShieldCheck, AlertTriangle, Calendar, Database, ArrowUpRight } from 'lucide-react';
import type { BreachRecord } from '../types';
import { formatDatePt, formatNumberPt, translateDataClass } from '../utils/format';

interface BreachDetailDrawerProps {
  breach: BreachRecord | null;
  onClose: () => void;
  onInvestigateDomain: (domain: string) => void;
}

export function BreachDetailDrawer({
  breach,
  onClose,
  onInvestigateDomain,
}: BreachDetailDrawerProps) {
  if (!breach) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="breach-drawer-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-lg h-full theme-surface border-l theme-border flex flex-col shadow-2xl">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b theme-border">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-[#8E8EA0] mb-1">
              {breach.isVerified ? 'Incidente verificado' : 'Não verificado'}
              {breach.isSensitive ? ' · Sensível' : ''}
              {breach.isStealerLog ? ' · Stealer log' : ''}
            </p>
            <h2
              id="breach-drawer-title"
              className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#F4F4F7] truncate"
            >
              {breach.title}
            </h2>
            {breach.domain && (
              <p className="text-xs font-mono text-slate-500 dark:text-[#8E8EA0] mt-1">
                {breach.domain}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-[#8E8EA0] dark:hover:text-[#F4F4F7] hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          <div className="grid grid-cols-2 gap-4 pb-6 border-b theme-border">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#8E8EA0] mb-1">
                <Database className="w-3.5 h-3.5" />
                <span>Contas afetadas</span>
              </div>
              <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7]">
                {formatNumberPt(breach.pwnCount)}
              </p>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#8E8EA0] mb-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>Data do incidente</span>
              </div>
              <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-[#F4F4F7]">
                {formatDatePt(breach.breachDate)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-[#8E8EA0] block mb-1">
                Indexado em
              </span>
              <p className="text-sm font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {formatDatePt(breach.addedDate)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-[#8E8EA0] block mb-1">
                Classificação
              </span>
              <p className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                {breach.isVerified ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    <span>Verificado</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    <span>Em análise</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <section>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F7] mb-2">
              Resumo do incidente
            </h3>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {breach.description || 'Nenhuma descrição adicional disponível para este incidente.'}
            </p>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F7] mb-3">
              Tipos de dados comprometidos ({breach.dataClasses.length})
            </h3>
            <ul className="divide-y divide-slate-100 dark:divide-[#191922] border-t border-b theme-border">
              {breach.dataClasses.map((cls) => (
                <li
                  key={cls}
                  className="py-2.5 flex items-center justify-between gap-4 text-sm"
                >
                  <span className="text-slate-800 dark:text-slate-200">
                    {translateDataClass(cls)}
                  </span>
                  <span className="text-xs font-mono text-slate-400 dark:text-[#71717A] shrink-0">
                    {cls}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {(breach.isSpamList || breach.isMalware || breach.isFabricated || breach.isRetired) && (
            <section className="pt-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F4F7] mb-2">
                Observações técnicas
              </h3>
              <div className="text-xs text-slate-600 dark:text-[#8E8EA0] space-y-1">
                {breach.isSpamList && <p>Classificado como lista de spam / compilação comercial.</p>}
                {breach.isMalware && <p>Dados obtidos originalmente por malware / infostealer.</p>}
                {breach.isFabricated && <p>Marcado como possivelmente fabricado ou não autêntico.</p>}
                {breach.isRetired && <p>Incidente aposentado do monitoramento ativo.</p>}
              </div>
            </section>
          )}
        </div>

        <div className="px-6 py-4 border-t theme-border flex items-center justify-between gap-3">
          {breach.domain ? (
            <button
              type="button"
              onClick={() => {
                onInvestigateDomain(breach.domain);
                onClose();
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg theme-btn-accent transition-opacity whitespace-nowrap"
            >
              <Globe className="w-4 h-4" />
              <span>Analisar domínio</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="text-xs text-slate-500 dark:text-[#8E8EA0]">
              Domínio não informado na fonte
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-[#24242F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14141B] transition-colors whitespace-nowrap"
          >
            Fechar
          </button>
        </div>
      </aside>
    </div>
  );
}
