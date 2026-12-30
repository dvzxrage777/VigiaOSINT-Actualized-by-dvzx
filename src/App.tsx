import { useCallback, useEffect, useState } from 'react';
import { Menu, X, LogOut } from 'lucide-react';
import type {
  BreachesResponse,
  BreachRecord,
  NavSection,
  SearchHistoryItem,
  ThemeId,
  WatchlistItem,
} from './types';
import {
  saveHistory,
  saveWatchlist,
} from './utils/storage';
import { OverviewView } from './components/OverviewView';
import { SearchReportView } from './components/SearchReportView';
import { CatalogView } from './components/CatalogView';
import { EmailCheckView } from './components/EmailCheckView';
import { PasswordCheckView } from './components/PasswordCheckView';
import { DomainReconView } from './components/DomainReconView';
import { IpIntelView } from './components/IpIntelView';
import { UsernameView } from './components/UsernameView';
import { WatchlistView } from './components/WatchlistView';
import { ApiDocsView } from './components/ApiDocsView';
import { BreachDetailDrawer } from './components/BreachDetailDrawer';
import { AuthModal, type CustomAuthUser, type PendingPinChallenge } from './components/AuthModal';
import { PinGate } from './components/PinGate';
import { setActiveAuthToken } from './utils/authFetch';
import { ProfileView } from './components/ProfileView';
import { VigiaLogo } from './components/VigiaLogo';
import { CosmicArcadeBackdrop } from './components/CosmicArcadeBackdrop';

interface CustomSession {
  token: string;
  user: CustomAuthUser;
}

const FIXED_THEME: ThemeId = 'oathnet';

const TOP_NAV: Array<{ id: NavSection; label: string }> = [
  { id: 'overview', label: 'Buscar' },
  { id: 'catalog', label: 'Bases' },
  { id: 'domain', label: 'Domínios' },
  { id: 'watchlist', label: 'Monitoramento' },
  { id: 'api', label: 'API' },
];

const TOOL_SUBNAV: Array<{ id: NavSection; label: string }> = [
  { id: 'email', label: 'E-mail' },
  { id: 'password', label: 'Senhas' },
  { id: 'domain', label: 'Domínio' },
  { id: 'ip', label: 'IP' },
  { id: 'username', label: 'Username' },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const theme: ThemeId = FIXED_THEME;

  const [customSession, setCustomSession] = useState<CustomSession | null>(null);
  const [pinChallenge, setPinChallenge] = useState<PendingPinChallenge | null>(null);
  const [pendingDestination, setPendingDestination] = useState<NavSection | null>(null);
  const [authModal, setAuthModal] = useState<{ open: boolean; mode: 'signin' | 'signup' }>({ open: false, mode: 'signin' });
  const isSignedIn = Boolean(customSession);
  const accountLabel = customSession?.user.username || 'Conta';

  const [catalog, setCatalog] = useState<BreachesResponse | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedBreach, setSelectedBreach] = useState<BreachRecord | null>(null);
  const [pendingQuery, setPendingQuery] = useState<{
    section: 'email' | 'domain' | 'ip' | 'username';
    value: string;
  } | null>(null);
  const [pendingAutoQuery, setPendingAutoQuery] = useState<string | null>(null);

  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [history, setHistory] = useState<SearchHistoryItem[]>([]);

  // Lock theme permanently to OathNet dark palette
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', FIXED_THEME);
    root.classList.add('dark');
  }, []);
  const handleAuthChallenge = useCallback((challenge: PendingPinChallenge) => {
    setAuthModal((prev) => ({ ...prev, open: false }));
    setPinChallenge(challenge);
  }, []);

  const handlePinSuccess = useCallback(async (token: string, authUser: CustomAuthUser) => {
    setActiveAuthToken(token);
    setCustomSession({ token, user: authUser });
    setSection(pendingDestination || 'overview');
    setPinChallenge(null);
    setPendingDestination(null);
    try {
      const res = await fetch('/api/user/data', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = (await res.json()) as { watchlist?: WatchlistItem[]; history?: SearchHistoryItem[] };
        if (Array.isArray(data.watchlist)) setWatchlist(data.watchlist);
        if (Array.isArray(data.history)) setHistory(data.history);
      }
    } catch (err) { console.error('SQLite sync error:', err); }
  }, [pendingDestination]);

  const handleSignOut = () => {
    setActiveAuthToken(null);
    setCustomSession(null);
    setPinChallenge(null);
    setWatchlist([]);
    setHistory([]);
    setSection('overview');
  };

  const handleAccountDeleted = () => {
    setCustomSession(null);
    setActiveAuthToken(null);
    setWatchlist([]);
    setHistory([]);
    saveWatchlist([]);
    saveHistory([]);
    handleNavigate('overview');
  };

  const fetchCatalog = useCallback(async (force = false) => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const res = await fetch(`/api/breaches${force ? '?refresh=1' : ''}`);
      const data = await res.json();
      if (!res.ok) {
        setCatalogError(data.error || 'Não foi possível carregar o catálogo de vazamentos.');
        return;
      }
      setCatalog(data as BreachesResponse);
    } catch {
      setCatalogError('Erro de conexão ao sincronizar o catálogo público.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCatalog(false);
  }, [fetchCatalog]);

  const protectedSections = new Set<NavSection>(['report', 'email', 'password', 'domain', 'ip', 'username', 'watchlist', 'profile']);
  const handleNavigate = (next: NavSection) => {
    if (!customSession && protectedSections.has(next)) {
      setPendingDestination(next); setAuthModal({ open: true, mode: 'signin' }); setMobileMenuOpen(false); return;
    }
    setSection(next); setMobileMenuOpen(false); window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const handleQuickSearch = (type: 'email' | 'domain' | 'ip' | 'username', value: string) => {
    setPendingQuery({ section: type, value }); setPendingDestination(type);
    if (!customSession) { setAuthModal({ open: true, mode: 'signin' }); return; }
    handleNavigate(type);
  };
  const handleAutoSearch = useCallback((rawQuery: string) => {
    const cleaned = rawQuery.trim(); if (!cleaned) return;
    setPendingAutoQuery(cleaned); setPendingDestination('report');
    if (!customSession) { setAuthModal({ open: true, mode: 'signin' }); return; }
    setSection('report'); setMobileMenuOpen(false); window.scrollTo({ top: 0, behavior: 'instant' });
  }, [customSession]);

  const handleRecordHistory = useCallback((entry: Omit<SearchHistoryItem, 'id' | 'timestamp'>) => {
    if (!customSession) return;
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${customSession.token}` };
    void fetch('/api/user/history', { method: 'POST', headers, body: JSON.stringify(entry) }).then(r => r.ok ? r.json() : null).then((saved: SearchHistoryItem | null) => { if (saved) setHistory(prev => [saved, ...prev].slice(0, 40)); }).catch(console.error);
    const match = watchlist.find(i => i.type === entry.type && i.value.toLowerCase() === entry.value.toLowerCase());
    if (match) void fetch('/api/user/watchlist', { method: 'POST', headers, body: JSON.stringify({ type: entry.type, value: entry.value, lastSummary: entry.summary, lastStatus: entry.status }) }).then(r => r.ok ? r.json() : null).then((item: WatchlistItem | null) => { if (item) setWatchlist(prev => prev.map(i => i.id === item.id ? item : i)); }).catch(console.error);
  }, [customSession, watchlist]);
  const isWatched = useCallback((type: 'email' | 'domain' | 'username' | 'ip', value: string) => watchlist.some(i => i.type === type && i.value.toLowerCase() === value.toLowerCase()), [watchlist]);
  const handleToggleWatchlist = useCallback((type: 'email' | 'domain' | 'username' | 'ip', value: string, summary?: string, status?: 'clean' | 'exposed' | 'info' | 'warning') => {
    if (!customSession) return;
    const existing = watchlist.find(i => i.type === type && i.value.toLowerCase() === value.toLowerCase());
    if (existing) void fetch(`/api/user/watchlist/${encodeURIComponent(existing.id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${customSession.token}` } }).then(r => { if (r.ok) setWatchlist(prev => prev.filter(i => i.id !== existing.id)); }).catch(console.error);
    else void fetch('/api/user/watchlist', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customSession.token}` }, body: JSON.stringify({ type, value, lastSummary: summary, lastStatus: status }) }).then(r => r.ok ? r.json() : null).then((item: WatchlistItem | null) => { if (item) setWatchlist(prev => [item, ...prev]); }).catch(console.error);
  }, [customSession, watchlist]);
  const handleAddWatchlist = (type: 'email' | 'domain' | 'username' | 'ip', value: string) => {
    if (!customSession || watchlist.some(i => i.type === type && i.value.toLowerCase() === value.toLowerCase())) return;
    void fetch('/api/user/watchlist', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customSession.token}` }, body: JSON.stringify({ type, value }) }).then(r => r.ok ? r.json() : null).then((item: WatchlistItem | null) => { if (item) setWatchlist(prev => [item, ...prev]); }).catch(console.error);
  };
  const handleRemoveWatchlist = (id: string) => {
    if (!customSession) return;
    void fetch(`/api/user/watchlist/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${customSession.token}` } }).then(r => { if (r.ok) setWatchlist(prev => prev.filter(i => i.id !== id)); }).catch(console.error);
  };
  const handleClearHistory = () => {
    if (customSession) {
      void fetch('/api/user/history', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${customSession.token}` },
      }).catch((err) => console.error(err));
    }
    setHistory([]);
  };

  const handleRemoveHistoryItem = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const isToolSection =
    section === 'email' ||
    section === 'password' ||
    section === 'domain' ||
    section === 'ip' ||
    section === 'username';

  if (pinChallenge) return <div className="relative isolate min-h-screen overflow-hidden"><CosmicArcadeBackdrop /><PinGate challenge={pinChallenge} onSuccess={(token, authUser) => void handlePinSuccess(token, authUser)} onCancel={() => { setPinChallenge(null); setAuthModal({ open: true, mode: 'signin' }); }} /></div>;

  return (
    <div className="relative isolate min-h-screen flex flex-col overflow-x-clip">
      {/* 3D + Arcade Cosmic Horizon Backdrop using user's wallpaper */}
      <CosmicArcadeBackdrop />

      {/* Floating Capsule Top Navigation Bar (matching OathNet screenshots, 3 clean zones) */}
      <div className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 pt-3 pb-2 pointer-events-none">
        <header className="pointer-events-auto max-w-6xl mx-auto h-14 px-4 sm:px-5 rounded-2xl floating-nav-shell flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="text-base font-semibold tracking-tight font-display whitespace-nowrap shrink-0 flex items-center gap-2.5"
            style={{ color: 'var(--text-primary)' }}
          >
            <VigiaLogo className="w-7 h-7" />
            <span>VigiaOSINT</span>
          </button>

          {/* Zone 2: 5 single-line nav links with crisp bottom underline */}
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium h-full"
            aria-label="Navegação principal"
          >
            {TOP_NAV.map((item) => {
              const active =
                item.id === section ||
                (item.id === 'overview' && section === 'report') ||
                (item.id === 'domain' && isToolSection);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`relative h-full inline-flex items-center transition-opacity whitespace-nowrap shrink-0 hover:opacity-100 ${
                    active ? 'opacity-100' : 'opacity-65'
                  }`}
                  style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span
                      className="absolute inset-x-0 bottom-3 h-[1.5px] rounded-full"
                      style={{ backgroundColor: 'var(--text-primary)' }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Sign In / Sign Up or Account capsule */}
          <div className="flex items-center gap-2 shrink-0">
            {isSignedIn ? (
              <div className="hidden md:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleNavigate('profile')}
                  className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border theme-border text-xs font-medium max-w-[175px] hover:opacity-90 transition-opacity"
                  style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                >
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0"
                    style={{
                      backgroundImage:
                        'linear-gradient(135deg, var(--accent-from), var(--accent-via))',
                    }}
                    aria-hidden="true"
                  >
                    {accountLabel.charAt(0).toUpperCase()}
                  </span>
                  <span className="truncate">{accountLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  aria-label="Sair da conta"
                  title="Sair"
                  className="p-2 rounded-lg theme-muted hover:opacity-100 opacity-75 transition-opacity"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAuthModal({ open: true, mode: 'signin' })}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg theme-muted hover:opacity-100 opacity-85 transition-opacity whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModal({ open: true, mode: 'signup' })}
                  className="px-4 py-1.5 text-xs font-semibold rounded-full theme-btn-solid whitespace-nowrap shrink-0"
                >
                  Sign Up
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              className="md:hidden p-2 rounded-lg theme-muted hover:opacity-100 transition-opacity"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </header>
      </div>

      {/* Mobile Dropdown Nav */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-x-4 top-20 z-30 rounded-2xl border p-4 space-y-1.5 shadow-2xl floating-nav-shell"
        >
          {[...TOP_NAV, ...TOOL_SUBNAV.filter((t) => t.id !== 'domain')].map((item) => (
            <button
              key={`${item.id}-${item.label}`}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                section === item.id ? 'theme-btn-solid' : 'theme-muted'
              }`}
            >
              {item.label}
            </button>
          ))}
          {isSignedIn && (
            <button
              type="button"
              onClick={() => handleNavigate('profile')}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${section === 'profile' ? 'theme-btn-solid' : 'theme-muted'}`}
            >
              Perfil
            </button>
          )}
          <div
            className="pt-3 mt-2 border-t flex items-center gap-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => {
                  void handleSignOut();
                  setMobileMenuOpen(false);
                }}
                className="flex-1 py-2.5 text-xs font-medium rounded-lg border theme-border"
                style={{ color: 'var(--text-primary)' }}
              >
                Sair ({accountLabel})
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAuthModal({ open: true, mode: 'signin' });
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 py-2.5 text-xs font-medium rounded-lg border theme-border"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthModal({ open: true, mode: 'signup' });
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 py-2.5 text-xs font-semibold rounded-full theme-btn-solid"
                >
                  Sign Up
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main
        className={
          section === 'overview'
            ? 'relative z-10 flex-1 w-full pb-12'
            : 'relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12'
        }
      >
        {isToolSection && (
          <div
            className="mb-6 flex items-center justify-between gap-4 border-b pb-4 overflow-x-auto"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="inline-flex items-center gap-1 p-1 rounded-full border theme-border"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              {TOOL_SUBNAV.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleNavigate(t.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    section === t.id ? 'theme-btn-solid' : 'theme-muted'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print hidden sm:inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-lg border theme-border theme-muted hover:opacity-100 transition-opacity whitespace-nowrap shrink-0"
            >
              Imprimir PDF
            </button>
          </div>
        )}

        {section === 'overview' && (
          <OverviewView
            catalog={catalog}
            loading={catalogLoading}
            error={catalogError}
            onRefresh={() => void fetchCatalog(true)}
            onAutoSearch={handleAutoSearch}
            onQuickSearch={handleQuickSearch}
            onNavigate={handleNavigate}
            onSelectBreach={setSelectedBreach}
            onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
            theme={theme}
            isSignedIn={isSignedIn}
            history={history}
            onClearHistory={handleClearHistory}
          />
        )}

        {section === 'report' && (
          <SearchReportView
            initialQuery={pendingAutoQuery || undefined}
            onConsumeInitialQuery={() => setPendingAutoQuery(null)}
            onAutoSearch={handleAutoSearch}
            history={history}
            onClearHistory={handleClearHistory}
            onRemoveHistoryItem={handleRemoveHistoryItem}
            onRecordHistory={handleRecordHistory}
            onToggleWatchlist={handleToggleWatchlist}
            isWatched={isWatched}
            onSelectBreach={setSelectedBreach}
            onInvestigateTool={handleQuickSearch}
          />
        )}

        {section === 'catalog' && (
          <CatalogView
            catalog={catalog}
            loading={catalogLoading}
            error={catalogError}
            onRefresh={() => void fetchCatalog(true)}
            onSelectBreach={setSelectedBreach}
          />
        )}

        {section === 'email' && (
          <EmailCheckView
            initialQuery={pendingQuery?.section === 'email' ? pendingQuery.value : undefined}
            onConsumeInitialQuery={() => setPendingQuery(null)}
            onRecordHistory={handleRecordHistory}
            onToggleWatchlist={handleToggleWatchlist}
            isWatched={isWatched}
            onSelectBreach={setSelectedBreach}
            onInvestigateDomain={(d) => handleQuickSearch('domain', d)}
          />
        )}

        {section === 'password' && <PasswordCheckView />}

        {section === 'domain' && (
          <DomainReconView
            initialQuery={pendingQuery?.section === 'domain' ? pendingQuery.value : undefined}
            onConsumeInitialQuery={() => setPendingQuery(null)}
            onRecordHistory={handleRecordHistory}
            onToggleWatchlist={handleToggleWatchlist}
            isWatched={isWatched}
            onSelectBreach={setSelectedBreach}
          />
        )}

        {section === 'ip' && (
          <IpIntelView
            initialQuery={pendingQuery?.section === 'ip' ? pendingQuery.value : undefined}
            onConsumeInitialQuery={() => setPendingQuery(null)}
            onRecordHistory={handleRecordHistory}
            onToggleWatchlist={handleToggleWatchlist}
            isWatched={isWatched}
          />
        )}

        {section === 'username' && (
          <UsernameView
            initialQuery={pendingQuery?.section === 'username' ? pendingQuery.value : undefined}
            onConsumeInitialQuery={() => setPendingQuery(null)}
            onRecordHistory={handleRecordHistory}
            onToggleWatchlist={handleToggleWatchlist}
            isWatched={isWatched}
          />
        )}

        {section === 'watchlist' && (
          <WatchlistView
            watchlist={watchlist}
            history={history}
            onAddWatchlist={handleAddWatchlist}
            onRemoveWatchlist={handleRemoveWatchlist}
            onClearHistory={handleClearHistory}
            onRunItem={handleQuickSearch}
          />
        )}

        {section === 'profile' && customSession && (
          <ProfileView
            customSession={customSession}
            onCustomSessionChange={setCustomSession}
            onAccountDeleted={handleAccountDeleted}
          />
        )}

        {section === 'api' && <ApiDocsView />}
      </main>

      <footer
        className="relative z-10 mt-auto border-t py-8"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5 text-xs theme-muted">
          <div className="space-y-1">
            <p className="font-medium" style={{ color: 'var(--text-primary)' }}>
              VigiaOSINT — Inteligência em vazamentos e fontes abertas
            </p>
            <p>
              Fontes: Have I Been Pwned, XposedOrNot, Pwned Passwords, Cloudflare DoH, RDAP e crt.sh.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => handleNavigate('api')}
              className="hover:opacity-100 opacity-85 transition-opacity whitespace-nowrap"
            >
              API Docs
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        key={`${authModal.open}-${authModal.mode}`}
        open={authModal.open}
        initialMode={authModal.mode}
        onClose={() => { setAuthModal((prev) => ({ ...prev, open: false })); setPendingDestination(null); setPendingQuery(null); setPendingAutoQuery(null); }}
        onChallenge={handleAuthChallenge}
      />

      <BreachDetailDrawer
        breach={selectedBreach}
        onClose={() => setSelectedBreach(null)}
        onInvestigateDomain={(d) => handleQuickSearch('domain', d)}
      />
    </div>
  );
}
