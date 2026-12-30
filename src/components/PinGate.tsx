import { useEffect, useState } from 'react';
import { ArrowLeft, Delete, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import type { CustomAuthUser, PendingPinChallenge } from './AuthModal';

interface PinGateProps {
  challenge: PendingPinChallenge;
  onSuccess: (token: string, user: CustomAuthUser) => void;
  onCancel: () => void;
}

type PinResponse = { token?: string; user?: CustomAuthUser; error?: string };

export function PinGate({ challenge, onSuccess, onCancel }: PinGateProps) {
  const [phase, setPhase] = useState<'create' | 'confirm'>('create');
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isSetup = challenge.step === 'setup';
  const currentValue = isSetup && phase === 'confirm' ? confirmation : pin;

  const pushDigit = (digit: string) => {
    setError(null);
    if (isSetup && phase === 'confirm') {
      setConfirmation((value) => (value.length < 6 ? value + digit : value));
    } else {
      setPin((value) => (value.length < 6 ? value + digit : value));
    }
  };

  const removeDigit = () => {
    setError(null);
    if (isSetup && phase === 'confirm') setConfirmation((value) => value.slice(0, -1));
    else setPin((value) => value.slice(0, -1));
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (/^[1-9]$/.test(event.key)) pushDigit(event.key);
      else if (event.key === 'Backspace') removeDigit();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleContinue = async () => {
    setError(null);
    if (isSetup && phase === 'create') {
      if (pin.length !== 6) return;
      setPhase('confirm');
      setConfirmation('');
      return;
    }
    if (currentValue.length !== 6) return;
    if (isSetup && confirmation !== pin) {
      setError('Os PINs não correspondem. Digite novamente para confirmar.');
      setConfirmation('');
      return;
    }

    setLoading(true);
    try {
      const endpoint = isSetup ? '/api/auth/pin/setup' : '/api/auth/pin/verify';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${challenge.challengeToken}`,
        },
        body: JSON.stringify(isSetup ? { pin, confirmPin: confirmation } : { pin }),
      });
      const data = (await response.json()) as PinResponse;
      if (!response.ok || !data.token || !data.user) {
        setError(data.error || 'Não foi possível validar o PIN. Tente novamente.');
        setPin('');
        setConfirmation('');
        if (data.error?.toLowerCase().includes('expir')) onCancel();
        return;
      }
      onSuccess(data.token, data.user);
    } catch {
      setError('Erro de conexão ao validar o PIN. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const title = isSetup ? (phase === 'create' ? 'Crie seu PIN de acesso' : 'Confirme seu PIN') : 'Digite seu PIN';
  const subtitle = isSetup
    ? phase === 'create'
      ? 'Defina um PIN numérico de seis dígitos para proteger sua conta.'
      : 'Digite novamente os seis dígitos para confirmar.'
    : `Confirme sua identidade, ${challenge.user.username}.`;

  return (
    <div className="fixed inset-0 z-[70] flex min-h-screen items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="pin-gate-title">
      <section className="w-full max-w-md overflow-hidden rounded-2xl border theme-surface shadow-2xl">
        <div className="h-1 w-full" style={{ backgroundImage: 'linear-gradient(90deg, var(--accent-from), var(--accent-via), var(--accent-to))' }} />
        <div className="p-6 sm:p-7">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ backgroundImage: 'linear-gradient(135deg, var(--accent-from), var(--accent-via), var(--accent-to))' }}>
              {isSetup ? <KeyRound className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
            </span>
            <div>
              <h2 id="pin-gate-title" className="text-lg font-semibold">{title}</h2>
              <p className="text-xs theme-muted">{subtitle}</p>
            </div>
          </div>

          <div className="mb-5 flex justify-center gap-2.5" aria-label={`${currentValue.length} de 6 dígitos digitados`}>
            {Array.from({ length: 6 }, (_, index) => (
              <span key={index} className="flex h-11 w-10 items-center justify-center rounded-lg border text-lg font-semibold theme-border" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}>
                {currentValue[index] ? '•' : ''}
              </span>
            ))}
          </div>

          <div className="mx-auto grid max-w-xs grid-cols-4 gap-2" aria-label="Teclado numérico do PIN">
            {'12345678'.split('').map((digit) => (
              <button key={digit} type="button" onClick={() => pushDigit(digit)} disabled={loading || currentValue.length >= 6} aria-label={`Dígito ${digit}`} className="h-12 rounded-xl border text-base font-semibold transition hover:border-violet-400 hover:bg-white/5 disabled:opacity-50 theme-border" style={{ color: 'var(--text-primary)' }}>
                {digit}
              </button>
            ))}
            <button type="button" onClick={() => pushDigit('9')} disabled={loading || currentValue.length >= 6} aria-label="Dígito 9" className="col-span-2 col-start-2 h-12 rounded-xl border text-base font-semibold transition hover:border-violet-400 hover:bg-white/5 disabled:opacity-50 theme-border" style={{ color: 'var(--text-primary)' }}>
              9
            </button>
          </div>

          <div className="mt-3 flex justify-center">
            <button type="button" onClick={removeDigit} disabled={loading || currentValue.length === 0} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs theme-muted transition hover:opacity-100 disabled:opacity-40" aria-label="Apagar último dígito">
              <Delete className="h-4 w-4" /> Apagar último
            </button>
          </div>

          {error && <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-center text-xs leading-relaxed text-red-300">{error}</p>}

          <button type="button" onClick={() => void handleContinue()} disabled={loading || currentValue.length !== 6} className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold theme-btn-accent disabled:opacity-50">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? 'Validando…' : isSetup ? (phase === 'create' ? 'Continuar' : 'Salvar PIN e abrir dashboard') : 'Confirmar PIN e entrar'}
          </button>

          <button type="button" onClick={onCancel} disabled={loading} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs theme-muted transition hover:opacity-100 disabled:opacity-50">
            <ArrowLeft className="h-3.5 w-3.5" /> Sair e voltar ao login
          </button>
        </div>
      </section>
    </div>
  );
}
