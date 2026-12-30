import { useState, type FormEvent } from 'react';
import { authFetch } from '../utils/authFetch';
import { Eye, EyeOff, ShieldCheck, AlertTriangle, Loader2, Lock } from 'lucide-react';
import type { PasswordRangeResponse } from '../types';
import { formatDateTimePt, formatNumberPt, sha1HexUpper } from '../utils/format';

const VAULT_IMG = '/src/assets/images/privacy_vault_surface_1798533186260.jpg';

export function PasswordCheckView() {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    prefix: string;
    suffixLength: number;
    count: number;
    candidatesChecked: number;
    checkedAt: string;
    strengthNote: string;
  } | null>(null);

  const evaluateStrength = (pwd: string): string => {
    if (pwd.length < 8) return 'Curta (recomendado ao menos 12 caracteres)';
    const classes =
      (/[a-z]/.test(pwd) ? 1 : 0) +
      (/[A-Z]/.test(pwd) ? 1 : 0) +
      (/\d/.test(pwd) ? 1 : 0) +
      (/[^a-zA-Z0-9]/.test(pwd) ? 1 : 0);
    if (pwd.length >= 14 && classes >= 3) return 'Comprimento e variedade adequados';
    if (pwd.length >= 10 && classes >= 2) return 'Moderada (aumente o tamanho ou use frase-senha)';
    return 'Previsível (misture letras, números e símbolos)';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setLoading(true);
    setError(null);
    try {
      const fullHash = await sha1HexUpper(password);
      const prefix = fullHash.slice(0, 5);
      const suffix = fullHash.slice(5);

      const res = await authFetch(`/api/check-password?prefix=${encodeURIComponent(prefix)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Falha ao consultar a base de senhas.');
        setResult(null);
        return;
      }

      const rangeData = data as PasswordRangeResponse;
      const match = rangeData.suffixes.find((item) => item.suffix === suffix);

      setResult({
        prefix,
        suffixLength: suffix.length,
        count: match ? match.count : 0,
        candidatesChecked: rangeData.suffixes.length,
        checkedAt: rangeData.checkedAt,
        strengthNote: evaluateStrength(password),
      });
    } catch {
      setError('Não foi possível concluir a verificação agora.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Editorial Privacy Header */}
      <section className="relative overflow-hidden rounded-xl border theme-border bg-[#060608]">
        <div className="absolute inset-0 bg-gradient-to-br from-[#060608] to-[#111117]">
          <img
            src={VAULT_IMG}
            alt="Arquitetura de privacidade e k-anonimato"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-30"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060608]/95 via-[#060608]/80 to-[#060608]/60" />
        </div>
        <div className="relative z-10 px-6 py-8 md:px-8 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs text-slate-300 mb-2">
            <Lock className="w-3.5 h-3.5 text-blue-400" />
            <span>Modelo de privacidade k-Anonimato</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Verificador de senhas vazadas
          </h1>
          <p className="text-sm text-slate-300 mt-2 leading-relaxed">
            Sua senha nunca sai deste navegador. Calculamos o hash SHA-1 localmente e enviamos
            apenas os 5 primeiros caracteres para a API Pwned Passwords. A comparação final ocorre
            100% no seu dispositivo.
          </p>
        </div>
      </section>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border theme-border theme-surface p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (!e.target.value) setResult(null);
              }}
              placeholder="Digite uma senha para testar..."
              autoComplete="new-password"
              aria-label="Senha para verificação local"
              className="w-full pl-4 pr-11 py-2.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24242F] bg-slate-50 dark:bg-[#070709] text-slate-900 dark:text-[#F4F4F7] placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={loading || !password}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg theme-btn-accent text-sm font-medium transition-opacity disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verificando</span>
              </>
            ) : (
              <span>Verificar com k-Anonimato</span>
            )}
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">
          Dica: você pode testar com uma senha comum como <code className="font-mono">123456</code>{' '}
          ou <code className="font-mono">password</code> para ver a detecção real em ação.
        </p>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 px-5 py-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-xl border theme-border theme-surface p-6 space-y-6">
          <div className="flex items-start gap-3.5">
            {result.count > 0 ? (
              <AlertTriangle className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
            )}
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F4F4F7]">
                {result.count > 0
                  ? `Senha comprometida — encontrada ${formatNumberPt(result.count)} ${result.count === 1 ? 'vez' : 'vezes'}`
                  : 'Nenhuma ocorrência encontrada em vazamentos conhecidos'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {result.count > 0
                  ? 'Não utilize esta senha em nenhum serviço. Substitua imediatamente por uma frase-senha única ou utilize um gerenciador de senhas.'
                  : 'Esta combinação não consta na base pública Pwned Passwords. Mantenha senhas exclusivas por serviço e ative autenticação em dois fatores.'}
              </p>
            </div>
          </div>

          <div className="pt-5 border-t theme-border grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">Prefixo SHA-1 enviado</p>
              <p className="text-lg font-mono font-semibold text-slate-900 dark:text-[#F4F4F7] mt-1">
                {result.prefix}
                <span className="text-slate-400 dark:text-[#556478] text-sm font-normal">
                  {' '}
                  + {result.suffixLength} chars locais
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">
                Candidatos comparados no navegador
              </p>
              <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-[#F4F4F7] mt-1">
                {formatNumberPt(result.candidatesChecked)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-[#8E8EA0]">Estrutura da senha</p>
              <p className="text-sm font-medium text-slate-900 dark:text-[#F4F4F7] mt-1.5">
                {result.strengthNote}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-400 dark:text-[#71717A]">
            Verificado em {formatDateTimePt(result.checkedAt)} · Fonte: Pwned Passwords Range API
            (com padding habilitado).
          </p>
        </div>
      )}
    </div>
  );
}
