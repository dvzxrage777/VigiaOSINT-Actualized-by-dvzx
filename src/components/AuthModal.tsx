import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, LockKeyhole, Shield, UserRound, X } from 'lucide-react';
import type { ThemeId } from '../types';

export interface CustomAuthUser {
  id: string;
  username: string;
  displayName: string;
  theme: ThemeId;
}

export type PinChallengeStep = 'setup' | 'verify';

export interface PendingPinChallenge {
  challengeToken: string;
  step: PinChallengeStep;
  user: CustomAuthUser;
}

interface AuthModalProps {
  open: boolean;
  initialMode: 'signin' | 'signup';
  onClose: () => void;
  onChallenge: (challenge: PendingPinChallenge) => void;
}

type AuthResponse = {
  challengeToken?: string;
  step?: PinChallengeStep;
  user?: CustomAuthUser;
  error?: string;
};

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;

function hasStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 128 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

export function AuthModal({ open, initialMode, onClose, onChallenge }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setError(null);
  }, [open, initialMode]);

  if (!open) return null;

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next);
    setPassword('');
    setConfirmPassword('');
    setError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const normalizedUsername = username.trim().toLowerCase();
    if (!USERNAME_RE.test(normalizedUsername)) {
      setError('Use um nome de usuário de 3 a 32 caracteres: letras, números, ponto, hífen ou sublinhado.');
      return;
    }
    if (mode === 'signup') {
      if (!hasStrongPassword(password)) {
        setError('A senha precisa ter 8–128 caracteres, maiúscula, minúscula, número e caractere especial.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As senhas não correspondem. Confira os dois campos.');
        return;
      }
    } else if (!password) {
      setError('Informe sua senha.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/auth/${mode === 'signup' ? 'signup' : 'signin'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: normalizedUsername,
          password,
          ...(mode === 'signup' ? { confirmPassword } : {}),
        }),
      });
      const data = (await response.json()) as AuthResponse;
      if (!response.ok || !data.challengeToken || !data.step || !data.user) {
        setError(data.error || (mode === 'signup' ? 'Não foi possível criar a conta.' : 'Usuário ou senha incorretos.'));
        return;
      }
      onChallenge({ challengeToken: data.challengeToken, step: data.step, user: data.user });
    } catch {
      setError('Erro de conexão com o servidor. Tente novamente em instantes.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <button type="button" className="fixed inset-0 cursor-default bg-black/75 backdrop-blur-sm" aria-label="Fechar janela de autenticação" onClick={onClose} />
      <section className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border theme-surface shadow-2xl">
        <div className="h-1 w-full" style={{ backgroundImage: 'linear-gradient(90deg, var(--accent-from), var(--accent-via), var(--accent-to))' }} />
        <div className="p-6 sm:p-7">
          <header className="mb-6 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ backgroundImage: 'linear-gradient(135deg, var(--accent-from), var(--accent-via), var(--accent-to))' }}>
                <Shield className="h-5 w-5" />
              </span>
              <div>
                <h2 id="auth-modal-title" className="text-lg font-semibold">{mode === 'signin' ? 'Entrar na conta' : 'Criar conta'}</h2>
                <p className="text-xs theme-muted">Acesso protegido por senha e PIN</p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 theme-muted opacity-80 transition hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="mb-5 grid grid-cols-2 rounded-lg border p-1 theme-border" style={{ backgroundColor: 'var(--bg-canvas)' }}>
            {(['signin', 'signup'] as const).map((item) => (
              <button key={item} type="button" onClick={() => switchMode(item)} className={`rounded-md py-2 text-xs font-medium transition-colors ${mode === item ? 'theme-btn-accent' : 'theme-muted hover:opacity-100'}`}>
                {item === 'signin' ? 'Entrar' : 'Criar conta'}
              </button>
            ))}
          </div>

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3.5">
            <label className="block space-y-1.5 text-xs font-medium theme-muted" htmlFor="auth-username">
              Nome de usuário
              <span className="relative block">
                <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                <input id="auth-username" required minLength={3} maxLength={32} autoCapitalize="none" autoCorrect="off" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="seu_usuario" className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm theme-border" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }} />
              </span>
            </label>

            <label className="block space-y-1.5 text-xs font-medium theme-muted" htmlFor="auth-password">
              Senha
              <span className="relative block">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                <input id="auth-password" type="password" required minLength={mode === 'signup' ? 8 : 1} maxLength={128} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm theme-border" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }} />
              </span>
            </label>

            {mode === 'signup' && (
              <>
                <label className="block space-y-1.5 text-xs font-medium theme-muted" htmlFor="auth-confirm-password">
                  Repita a senha
                  <span className="relative block">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                    <input id="auth-confirm-password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Digite a senha novamente" className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm theme-border" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }} />
                  </span>
                </label>
                <p className="text-[11px] leading-relaxed theme-muted">Use maiúscula, minúscula, número e caractere especial. Depois do cadastro, você criará um PIN de seis dígitos. Não há recuperação por e-mail; guarde suas credenciais com segurança.</p>
              </>
            )}

            {error && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-300">{error}</p>}

            <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold theme-btn-accent disabled:opacity-50">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{loading ? 'Aguarde…' : mode === 'signin' ? 'Entrar e informar PIN' : 'Criar conta'}</span>
            </button>
          </form>

          <p className="mt-5 text-center text-xs theme-muted">
            {mode === 'signin' ? 'Ainda não tem conta? ' : 'Já possui uma conta? '}
            <button type="button" onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')} className="font-medium underline underline-offset-4" style={{ color: 'var(--text-primary)' }}>
              {mode === 'signin' ? 'Cadastre-se' : 'Fazer login'}
            </button>
          </p>
        </div>
      </section>
    </div>
  );
}
