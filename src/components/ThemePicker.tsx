import type { ThemeId } from '../types';

export const THEME_OPTIONS: Array<{
  id: ThemeId;
  label: string;
  swatch: string;
}> = [
  {
    id: 'oathnet',
    label: 'OathNet',
    swatch: 'linear-gradient(135deg, #7C3AED 0%, #3B82F6 55%, #06B6D4 100%)',
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    swatch: 'linear-gradient(135deg, #2563EB 0%, #0EA5E9 55%, #22D3EE 100%)',
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    swatch: 'linear-gradient(135deg, #27272A 0%, #71717A 55%, #F4F4F5 100%)',
  },
  {
    id: 'light',
    label: 'Claro',
    swatch: 'linear-gradient(135deg, #FFFFFF 0%, #E2E5EF 55%, #6D28D9 100%)',
  },
];

interface ThemePickerProps {
  theme: ThemeId;
  onChange: (next: ThemeId) => void;
}

export function ThemePicker({ theme, onChange }: ThemePickerProps) {
  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-lg border theme-border"
      style={{ backgroundColor: 'var(--bg-surface)' }}
      role="group"
      aria-label="Selecionar tema de cores"
    >
      {THEME_OPTIONS.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
              active ? 'shadow-sm' : 'opacity-70 hover:opacity-100'
            }`}
            style={
              active
                ? { backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }
                : { color: 'var(--text-muted)' }
            }
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
              style={{ backgroundImage: opt.swatch }}
              aria-hidden="true"
            />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
