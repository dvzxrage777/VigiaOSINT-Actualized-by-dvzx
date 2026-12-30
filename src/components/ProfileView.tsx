import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, BadgeCheck, Check, KeyRound, LockKeyhole, Save, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import type { CustomAuthUser } from './AuthModal';

interface CustomSession {
  token: string;
  user: CustomAuthUser;
}

interface ProfileViewProps {
  customSession: CustomSession;
  onCustomSessionChange: (session: CustomSession) => void;
  onAccountDeleted: () => void;
}

type ApiResult = { ok?: boolean; message?: string; error?: string; user?: CustomAuthUser };

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const strongPassword = (value: string) => value.length >= 8 && value.length <= 128 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value);
const inputClass = 'w-full rounded-xl border px-4 py-3 text-sm outline-none transition focus:border-violet-400';
const inputStyle = { backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' };
const cardClass = 'rounded-2xl border p-5 sm:p-6';
const cardStyle = { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' };

export function ProfileView({ customSession, onCustomSessionChange, onAccountDeleted }: ProfileViewProps) {
  const [username, setUsername] = useState(customSession.user.username);
  const [savingUsername, setSavingUsername] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => setUsername(customSession.user.username), [customSession.user.username]);

  const authHeaders = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${customSession.token}` });
  const showError = (message: string) => setNotice({ kind: 'error', text: message });

  const saveUsername = async (event: FormEvent) => {
    event.preventDefault();
    const normalized = username.trim().toLowerCase();
    if (!USERNAME_RE.test(normalized)) {
      showError('Use 3 a 32 caracteres: letras, números, ponto, hífen ou sublinhado.');
      return;
    }
    setSavingUsername(true);
    setNotice(null);
    try {
      const response = await fetch('/api/user/profile', { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ username: normalized }) });
      const data = (await response.json()) as ApiResult;
      if (!response.ok || !data.user) throw new Error(data.error || 'Não foi possível atualizar o nome de usuário.');
      onCustomSessionChange({ token: customSession.token, user: data.user });
      setNotice({ kind: 'success', text: 'Nome de usuário atualizado.' });
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Não foi possível atualizar o nome de usuário.');
    } finally {
      setSavingUsername(false);
    }
  };

  const updatePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!strongPassword(newPassword)) {
      showError('A nova senha precisa ter 8–128 caracteres, maiúscula, minúscula, número e caractere especial.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showError('As novas senhas não correspondem.');
      return;
    }
    setSavingPassword(true);
    setNotice(null);
    try {
      const response = await fetch('/api/user/password', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(data.error || 'Não foi possível atualizar a senha.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice({ kind: 'success', text: data.message || 'Senha atualizada.' });
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Não foi possível atualizar a senha.');
    } finally {
      setSavingPassword(false);
    }
  };

  const deleteAccount = async () => {
    if (!deletePassword) {
      showError('Digite sua senha atual para confirmar a exclusão.');
      return;
    }
    setDeleting(true);
    setNotice(null);
    try {
      const response = await fetch('/api/user/account', { method: 'DELETE', headers: authHeaders(), body: JSON.stringify({ currentPassword: deletePassword }) });
      const data = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(data.error || 'Não foi possível excluir a conta.');
      onAccountDeleted();
    } catch (error) {
      setDeleting(false);
      showError(error instanceof Error ? error.message : 'Não foi possível excluir a conta.');
    }
  };

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] theme-muted">Conta</p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Meu perfil</h1>
        <p className="max-w-2xl text-sm theme-muted">Gerencie seu nome de usuário e as credenciais de acesso.</p>
      </header>

      {notice && (
        <div role="status" className="flex items-start gap-2 rounded-xl border px-4 py-3 text-sm" style={{ borderColor: notice.kind === 'error' ? 'rgba(248,113,113,.35)' : 'var(--border-subtle)', backgroundColor: notice.kind === 'error' ? 'rgba(127,29,29,.18)' : 'var(--bg-surface)', color: notice.kind === 'error' ? '#fecaca' : 'var(--text-primary)' }}>
          {notice.kind === 'error' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <Check className="mt-0.5 h-4 w-4 shrink-0" />}
          <p>{notice.text}</p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className={`${cardClass} flex items-center gap-4`} style={cardStyle}>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white" style={{ backgroundImage: 'linear-gradient(135deg, var(--accent-from), var(--accent-via))' }}>{customSession.user.username.charAt(0).toUpperCase()}</div>
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{customSession.user.username}</p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] theme-muted" style={{ borderColor: 'var(--border-subtle)' }}><BadgeCheck className="h-3.5 w-3.5" />Conta por usuário e senha</span>
          </div>
        </div>
        <div className={`${cardClass} flex items-start gap-3`} style={cardStyle}>
          <div className="rounded-xl p-2.5" style={{ backgroundColor: 'rgba(139,92,246,.14)', color: 'var(--accent-lavender)' }}><ShieldCheck className="h-5 w-5" /></div>
          <div><p className="text-xs theme-muted">Plano atual</p><p className="mt-1 text-lg font-semibold">Gratuito</p><p className="mt-1 text-xs theme-muted">Planos pagos e cobrança ainda não estão integrados.</p></div>
        </div>
      </div>

      <section className={cardClass} style={cardStyle}>
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-xl p-2" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent-lavender)' }}><UserRound className="h-5 w-5" /></div>
          <div><h2 className="font-semibold">Nome de usuário</h2><p className="text-xs theme-muted">Este é o identificador usado para entrar na conta.</p></div>
        </div>
        <form onSubmit={(event) => void saveUsername(event)} className="max-w-xl space-y-3">
          <label className="block space-y-1.5 text-xs theme-muted" htmlFor="profile-username">Nome de usuário
            <input id="profile-username" className={inputClass} style={inputStyle} value={username} maxLength={32} autoComplete="username" onChange={(event) => setUsername(event.target.value)} />
          </label>
          <button type="submit" disabled={savingUsername} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold theme-btn-solid disabled:opacity-60"><Save className="h-4 w-4" />{savingUsername ? 'Salvando…' : 'Salvar nome de usuário'}</button>
        </form>
      </section>

      <section className={cardClass} style={cardStyle}>
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-xl p-2" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent-lavender)' }}><KeyRound className="h-5 w-5" /></div>
          <div><h2 className="font-semibold">Segurança</h2><p className="text-xs theme-muted">A senha atual é necessária para alterá-la. Não há recuperação por e-mail.</p></div>
        </div>
        <form onSubmit={(event) => void updatePassword(event)} className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1.5 text-xs theme-muted">Senha atual<input className={inputClass} style={inputStyle} type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
          <label className="space-y-1.5 text-xs theme-muted">Nova senha<input className={inputClass} style={inputStyle} type="password" autoComplete="new-password" minLength={8} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
          <label className="space-y-1.5 text-xs theme-muted md:col-span-2">Repita a nova senha<input className={inputClass} style={inputStyle} type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
          <div className="md:col-span-2"><button type="submit" disabled={savingPassword} className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold theme-border theme-muted disabled:opacity-60"><LockKeyhole className="h-4 w-4" />{savingPassword ? 'Atualizando…' : 'Alterar senha'}</button></div>
        </form>
        <p className="mt-3 text-xs theme-muted">A senha deve ter 8–128 caracteres, com maiúscula, minúscula, número e caractere especial.</p>
      </section>

      <section className="rounded-2xl border p-5 sm:p-6" style={{ borderColor: 'rgba(248,113,113,.28)', backgroundColor: 'rgba(127,29,29,.08)' }}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <div className="rounded-xl p-2" style={{ backgroundColor: 'rgba(127,29,29,.25)', color: '#fca5a5' }}><Trash2 className="h-5 w-5" /></div>
            <div><h2 className="font-semibold">Excluir conta</h2><p className="mt-1 max-w-xl text-xs theme-muted">Seu perfil, histórico e monitoramento serão removidos. Você poderá criar outra conta com o mesmo nome de usuário, mas os dados apagados não poderão ser recuperados.</p></div>
          </div>
          {!deleteOpen && <button type="button" onClick={() => { setDeleteOpen(true); setNotice(null); }} className="shrink-0 rounded-xl border px-4 py-2.5 text-sm font-semibold" style={{ borderColor: 'rgba(248,113,113,.4)', color: '#fca5a5' }}>Excluir minha conta</button>}
        </div>
        {deleteOpen && <div className="mt-5 space-y-3 border-t pt-4" style={{ borderColor: 'rgba(248,113,113,.2)' }}>
          <p className="text-sm font-medium" style={{ color: '#fecaca' }}>Digite sua senha atual para confirmar a exclusão dos dados da conta.</p>
          <input className={inputClass} style={inputStyle} type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} placeholder="Senha atual" aria-label="Senha atual para confirmar a exclusão" />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={deleting || !deletePassword} onClick={() => void deleteAccount()} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: '#b91c1c' }}>{deleting ? 'Excluindo…' : 'Confirmar exclusão da conta'}</button>
            <button type="button" disabled={deleting} onClick={() => { setDeleteOpen(false); setDeletePassword(''); }} className="rounded-xl border px-4 py-2.5 text-sm font-medium theme-border theme-muted">Cancelar</button>
          </div>
        </div>}
      </section>
    </section>
  );
}
