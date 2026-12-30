import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Database,
  Globe,
  KeyRound,
  Mail,
  Network,
  UserSearch,
} from 'lucide-react';
import type { NavSection } from '../types';

interface KeypadModule {
  id: NavSection;
  keyLabel: string;
  tabId: 'accounts' | 'breaches' | 'domains' | 'identity';
  headlineTop: string;
  headlineAccent: string;
  metaLine: string;
  previewTitle: string;
  previewSub: string;
  icon: typeof Mail;
  ctaLabel: string;
}

const MODULES: KeypadModule[] = [
  {
    id: 'email',
    keyLabel: 'E-mail',
    tabId: 'accounts',
    headlineTop: 'Onde usei',
    headlineAccent: 'meu e-mail?',
    metaLine: 'Cruza vazamentos conhecidos, campos expostos e servidores MX.',
    previewTitle: 'Consulta de E-mail',
    previewSub: 'XposedOrNot · HIBP · Cloudflare DoH',
    icon: Mail,
    ctaLabel: 'Buscar e-mail',
  },
  {
    id: 'username',
    keyLabel: 'Username',
    tabId: 'identity',
    headlineTop: 'Onde aparece',
    headlineAccent: 'este perfil?',
    metaLine: '6 redes públicas checadas em paralelo em tempo real.',
    previewTitle: 'Correlação de Username',
    previewSub: 'GitHub · GitLab · Dev.to · HN · Keybase · Reddit',
    icon: UserSearch,
    ctaLabel: 'Buscar username',
  },
  {
    id: 'domain',
    keyLabel: 'Domínio',
    tabId: 'domains',
    headlineTop: 'O que expõe',
    headlineAccent: 'um domínio?',
    metaLine: 'DNS, SPF/DMARC, RDAP/WHOIS e subdomínios crt.sh.',
    previewTitle: 'Recon de Domínio',
    previewSub: 'Cloudflare DoH · RDAP · crt.sh',
    icon: Globe,
    ctaLabel: 'Analisar domínio',
  },
  {
    id: 'ip',
    keyLabel: 'IP Público',
    tabId: 'domains',
    headlineTop: 'Quem opera',
    headlineAccent: 'este IP?',
    metaLine: 'ASN, organização, provedor, país e DNS reverso (PTR).',
    previewTitle: 'Inteligência de IP',
    previewSub: 'IPv4 & IPv6 públicos verificáveis',
    icon: Network,
    ctaLabel: 'Consultar IP',
  },
  {
    id: 'password',
    keyLabel: 'Senhas',
    tabId: 'accounts',
    headlineTop: 'Sua senha já',
    headlineAccent: 'vazou?',
    metaLine: 'Validação k-anonimato com hash SHA-1 local no navegador.',
    previewTitle: 'Pwned Passwords (Local)',
    previewSub: 'Apenas 5 caracteres do hash saem do dispositivo',
    icon: KeyRound,
    ctaLabel: 'Testar senha',
  },
  {
    id: 'catalog',
    keyLabel: 'Bases',
    tabId: 'breaches',
    headlineTop: 'Quais bases',
    headlineAccent: 'vazaram?',
    metaLine: 'Catálogo global atualizado direto da API pública HIBP.',
    previewTitle: 'Explorador de Bases',
    previewSub: 'Filtros por ano, dado comprometido e CSV',
    icon: Database,
    ctaLabel: 'Abrir catálogo',
  },
];

const TABS: Array<{ id: KeypadModule['tabId']; label: string; defaultKey: NavSection }> = [
  { id: 'accounts', label: 'Minhas contas', defaultKey: 'email' },
  { id: 'breaches', label: 'Vazamentos', defaultKey: 'catalog' },
  { id: 'domains', label: 'Domínios', defaultKey: 'domain' },
  { id: 'identity', label: 'Identidade', defaultKey: 'username' },
];

interface KeypadShowcaseProps {
  onNavigate: (section: NavSection) => void;
  totalBreaches: number | null;
}

export function KeypadShowcase({ onNavigate, totalBreaches }: KeypadShowcaseProps) {
  const [selectedId, setSelectedId] = useState<NavSection>('email');
  const activeIndex = Math.max(
    0,
    MODULES.findIndex((m) => m.id === selectedId),
  );
  const active = MODULES[activeIndex] || MODULES[0];
  const ActiveIcon = active.icon;

  return (
    <section className="cosmic-horizon relative w-full py-16 sm:py-24 overflow-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top row matching Screenshot #1 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 mb-12 sm:mb-14">
          <h2
            className="text-xl sm:text-2xl font-semibold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            O que o VigiaOSINT encontra
          </h2>

          <div
            className="inline-flex items-center p-1 rounded-full border theme-border overflow-x-auto max-w-full self-start sm:self-auto"
            style={{ backgroundColor: 'color-mix(in srgb, var(--bg-surface) 75%, transparent)' }}
          >
            {TABS.map((t) => {
              const isTabActive = active.tabId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.defaultKey)}
                  className={`px-4 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isTabActive ? 'border' : 'theme-muted hover:opacity-100 opacity-80'
                  }`}
                  style={
                    isTabActive
                      ? {
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }
                      : undefined
                  }
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2-Column split: Left Preview + Pixel Horizon Decor | Right Retro Arcade Macro Pad */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          <div className="lg:col-span-5 space-y-7 relative">
            <div>
              <h3
                className="text-4xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-[-0.035em] leading-[1.04] [text-wrap:balance]"
                style={{ color: 'var(--text-primary)' }}
              >
                {active.headlineTop}
                <br />
                <span className="theme-accent-text">{active.headlineAccent}</span>
              </h3>
              <p className="mt-4 text-sm sm:text-base theme-muted leading-relaxed max-w-sm">
                {active.metaLine}
              </p>
            </div>

            <div className="relative flex items-center gap-4">
              <div
                className="w-12 h-12 rounded-full border flex items-center justify-center shrink-0"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 85%, transparent)',
                  color: 'var(--accent-lavender)',
                }}
              >
                <ActiveIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0 relative z-[1]">
                <p
                  className="text-base font-semibold leading-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {active.previewTitle}
                </p>
                <p className="text-xs font-mono theme-muted mt-1 truncate">
                  {active.previewSub}
                </p>
              </div>

              {/* Retro pixel moon & mountain skyline accent matching OathNet */}
              <svg
                viewBox="0 0 128 56"
                className="hidden sm:block w-28 h-12 ml-auto shrink-0 opacity-60 pointer-events-none select-none"
                shapeRendering="crispEdges"
                aria-hidden="true"
              >
                {/* Pixel moon */}
                <rect x="64" y="6" width="8" height="2" fill="#e9e5ff" opacity="0.8" />
                <rect x="62" y="8" width="12" height="8" fill="#d8d0ff" opacity="0.75" />
                <rect x="64" y="16" width="8" height="2" fill="#b8acff" opacity="0.6" />
                {/* Pixel peaks */}
                <rect x="16" y="42" width="12" height="10" fill="#4c3f7a" />
                <rect x="20" y="38" width="8" height="4" fill="#63529c" />
                <rect x="34" y="32" width="20" height="20" fill="#3a2f62" />
                <rect x="38" y="26" width="12" height="6" fill="#59498f" />
                <rect x="42" y="22" width="4" height="4" fill="#7c68be" />
                <rect x="58" y="38" width="16" height="14" fill="#443770" />
                <rect x="62" y="34" width="8" height="4" fill="#66569e" />
                <rect x="82" y="28" width="22" height="24" fill="#342a59" />
                <rect x="86" y="22" width="14" height="6" fill="#544589" />
                <rect x="90" y="18" width="6" height="4" fill="#8b76d4" />
                <rect x="106" y="40" width="14" height="12" fill="#43366d" />
              </svg>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate(active.id)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full theme-btn-solid text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{active.ctaLabel}</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('catalog')}
                className="inline-flex items-center gap-1.5 text-sm font-medium theme-muted hover:opacity-100 opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>
                  {totalBreaches ? `Ver ${totalBreaches} bases` : 'Ver bases expostas'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive Retro Pixel-Arcade 6-Key Macro Pad */}
          <div className="lg:col-span-7 flex items-center justify-center py-8 lg:py-10 px-4">
            <div className="arcade-pad-wrap relative w-full max-w-[440px]">
              {/* Braided pixel USB cable snaking up from the top port */}
              <svg
                viewBox="0 0 120 74"
                className="w-28 h-16 mx-auto -mb-2 block pointer-events-none select-none"
                shapeRendering="crispEdges"
                aria-hidden="true"
              >
                {/* Curved stepped pixel cable */}
                <rect x="76" y="0" width="14" height="6" fill="#2d2744" />
                <rect x="70" y="6" width="14" height="6" fill="#3a3256" />
                <rect x="64" y="12" width="14" height="8" fill="#2f2947" />
                <rect x="58" y="20" width="14" height="10" fill="#3f365e" />
                <rect x="54" y="30" width="12" height="12" fill="#2b2542" />
                <rect x="52" y="42" width="12" height="12" fill="#3a3256" />
                <rect x="50" y="54" width="12" height="8" fill="#28223d" />
                {/* Highlight weave pixels */}
                <rect x="78" y="2" width="4" height="4" fill="#5e5285" />
                <rect x="68" y="14" width="4" height="4" fill="#5e5285" />
                <rect x="60" y="24" width="4" height="4" fill="#5e5285" />
                <rect x="56" y="36" width="4" height="4" fill="#5e5285" />
                <rect x="54" y="48" width="4" height="4" fill="#5e5285" />
                {/* Strain relief USB plug collar */}
                <rect x="44" y="60" width="24" height="14" fill="#1d182d" />
                <rect x="48" y="62" width="16" height="4" fill="#463c68" />
              </svg>

              {/* Stepped pixel-art macro pad body */}
              <div className="arcade-chassis-shadow">
                <div className="arcade-chassis p-4 sm:p-5">
                  {/* Top Bezel: pixel vent dots | VigiaOSINT | 6 pixel LEDs */}
                  <div className="flex items-center justify-between gap-2 mb-3.5 px-1.5 select-none pointer-events-none">
                    {/* Left speaker/vent pixel matrix */}
                    <div className="grid grid-cols-6 gap-[3px]" aria-hidden="true">
                      {Array.from({ length: 12 }).map((_, idx) => (
                        <span
                          key={idx}
                          className="w-[3px] h-[3px]"
                          style={{ backgroundColor: 'rgba(206, 194, 255, 0.35)' }}
                        />
                      ))}
                    </div>

                    <span
                      className="text-xs font-display font-bold tracking-wider uppercase"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      VigiaOSINT
                    </span>

                    {/* Right 6 square LED indicators syncing with the pressed key */}
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {MODULES.map((m, idx) => {
                        const lit = idx === activeIndex;
                        return (
                          <span
                            key={m.id}
                            className="w-2.5 h-2.5 border transition-colors"
                            style={
                              lit
                                ? {
                                    backgroundColor: 'var(--accent-mint)',
                                    borderColor: 'var(--accent-mint)',
                                    boxShadow: '0 0 8px var(--accent-mint)',
                                  }
                                : {
                                    backgroundColor: 'rgba(13, 11, 22, 0.7)',
                                    borderColor: 'rgba(206, 194, 255, 0.35)',
                                  }
                            }
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Recessed well holding the 3x2 pixel-stepped key grid */}
                  <div className="arcade-well p-2.5 sm:p-3">
                    <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                      {MODULES.map((mod) => {
                        const Icon = mod.icon;
                        const isActive = mod.id === selectedId;
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            onClick={() => {
                              if (isActive) {
                                onNavigate(mod.id);
                              } else {
                                setSelectedId(mod.id);
                              }
                            }}
                            className={`arcade-key-btn ${isActive ? 'arcade-key-btn-active' : ''}`}
                            aria-pressed={isActive}
                            title={
                              isActive
                                ? `Clique novamente para abrir ${mod.keyLabel}`
                                : `Selecionar ${mod.keyLabel}`
                            }
                          >
                            <span className="arcade-key-skirt" aria-hidden="true" />
                            <span className="arcade-key-face">
                              <Icon
                                className="w-6 h-6 sm:w-7 sm:h-7 pointer-events-none"
                                strokeWidth={2}
                              />
                              <span className="text-[11px] sm:text-xs font-semibold leading-none whitespace-nowrap pointer-events-none">
                                {mod.keyLabel}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bottom corner pixel screw rivets */}
                  <div
                    className="flex items-center justify-between px-1.5 pt-2.5 text-[10px] font-mono opacity-45 select-none pointer-events-none"
                    style={{ color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  >
                    <span>+</span>
                    <span className="tracking-widest text-[9px] uppercase">
                      {isActiveHint(active.keyLabel)}
                    </span>
                    <span>+</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function isActiveHint(label: string): string {
  return `KEY · ${label.toUpperCase()}`;
}
