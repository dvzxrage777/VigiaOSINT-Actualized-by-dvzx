import { useMemo } from 'react';
import { ArrowUpRight } from 'lucide-react';

export interface CorrelationNode {
  id: string;
  label: string;
  sublabel?: string;
  kind: 'breach' | 'domain' | 'mx' | 'subdomain' | 'profile' | 'network';
  onClick?: () => void;
}

interface EntityGraphProps {
  centerLabel: string;
  centerKind: string;
  nodes: CorrelationNode[];
  title?: string;
}

const KIND_STYLE: Record<
  CorrelationNode['kind'],
  { label: string; stroke: string; text: string }
> = {
  breach: {
    label: 'Vazamento',
    stroke: '#ef4444',
    text: 'text-red-500 dark:text-red-400',
  },
  domain: {
    label: 'Domínio',
    stroke: '#a1a1aa',
    text: 'text-zinc-600 dark:text-zinc-300',
  },
  mx: {
    label: 'Servidor MX',
    stroke: '#3b82f6',
    text: 'text-blue-600 dark:text-blue-400',
  },
  subdomain: {
    label: 'Subdomínio',
    stroke: '#71717a',
    text: 'text-zinc-600 dark:text-zinc-400',
  },
  profile: {
    label: 'Perfil público',
    stroke: '#10b981',
    text: 'text-emerald-600 dark:text-emerald-400',
  },
  network: {
    label: 'Rede / ASN',
    stroke: '#f59e0b',
    text: 'text-amber-600 dark:text-amber-400',
  },
};

export function EntityGraph({
  centerLabel,
  centerKind,
  nodes,
  title = 'Mapa de correlação',
}: EntityGraphProps) {
  const visibleNodes = useMemo(() => nodes.slice(0, 10), [nodes]);

  const width = 760;
  const height = 340;
  const cx = width / 2;
  const cy = height / 2;
  const rx = 270;
  const ry = 122;

  const positioned = useMemo(() => {
    const count = visibleNodes.length;
    return visibleNodes.map((node, i) => {
      const angle = (i / Math.max(count, 1)) * Math.PI * 2 - Math.PI / 2;
      return {
        node,
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      };
    });
  }, [visibleNodes, cx, cy]);

  if (visibleNodes.length === 0) return null;

  return (
    <section className="rounded-xl border theme-border theme-surface overflow-hidden">
      <div className="px-6 py-4 border-b theme-border flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h3>
          <p className="text-xs text-zinc-500 dark:text-[#8E8EA0] mt-0.5">
            Relações identificadas automaticamente a partir do alvo consultado
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-[#8E8EA0]">
          {visibleNodes.length} conexão(ões) exibidas
        </span>
      </div>

      {/* Desktop interactive SVG graph */}
      <div className="hidden md:block p-4 bg-zinc-50/70 dark:bg-[#08080B] bg-intel-grid">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[340px]"
          role="img"
          aria-label={`Mapa de correlação para ${centerLabel}`}
        >
          {/* Connection hairlines */}
          {positioned.map(({ node, x, y }) => {
            const style = KIND_STYLE[node.kind];
            return (
              <line
                key={`line-${node.id}`}
                x1={cx}
                y1={cy}
                x2={x}
                y2={y}
                stroke={style.stroke}
                strokeOpacity={0.35}
                strokeWidth={1.25}
                strokeDasharray={node.kind === 'subdomain' ? '4 4' : undefined}
              />
            );
          })}

          {/* Surrounding nodes */}
          {positioned.map(({ node, x, y }) => {
            const style = KIND_STYLE[node.kind];
            const rectW = 166;
            const rectH = 44;
            return (
              <g
                key={node.id}
                transform={`translate(${x - rectW / 2}, ${y - rectH / 2})`}
                onClick={node.onClick}
                className={node.onClick ? 'cursor-pointer group' : undefined}
              >
                <rect
                  width={rectW}
                  height={rectH}
                  rx={8}
                  className="fill-white dark:fill-[#111117] stroke-zinc-300 dark:stroke-[#272733] group-hover:stroke-zinc-500 dark:group-hover:stroke-zinc-400 transition-colors"
                  strokeWidth={1}
                />
                <text
                  x={12}
                  y={17}
                  fontSize={10}
                  fill={style.stroke}
                  fontFamily="DM Sans, sans-serif"
                  fontWeight={500}
                >
                  {style.label}
                </text>
                <text
                  x={12}
                  y={32}
                  fontSize={11.5}
                  fontFamily="JetBrains Mono, monospace"
                  className="fill-zinc-900 dark:fill-zinc-100"
                >
                  {node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label}
                </text>
              </g>
            );
          })}

          {/* Center target node */}
          <g transform={`translate(${cx - 98}, ${cy - 30})`}>
            <rect
              width={196}
              height={60}
              rx={10}
              className="fill-zinc-900 dark:fill-zinc-100 stroke-zinc-900 dark:stroke-white"
              strokeWidth={1.5}
            />
            <text
              x={98}
              y={22}
              textAnchor="middle"
              fontSize={10.5}
              fontFamily="DM Sans, sans-serif"
              className="fill-zinc-400 dark:fill-zinc-600"
            >
              {centerKind}
            </text>
            <text
              x={98}
              y={42}
              textAnchor="middle"
              fontSize={12.5}
              fontWeight={600}
              fontFamily="JetBrains Mono, monospace"
              className="fill-white dark:fill-zinc-950"
            >
              {centerLabel.length > 22 ? `${centerLabel.slice(0, 21)}…` : centerLabel}
            </text>
          </g>
        </svg>
      </div>

      {/* Compact mobile correlation list */}
      <ul className="md:hidden divide-y divide-zinc-100 dark:divide-[#191922]">
        {visibleNodes.map((node) => {
          const style = KIND_STYLE[node.kind];
          return (
            <li key={node.id}>
              <button
                type="button"
                disabled={!node.onClick}
                onClick={node.onClick}
                className="w-full px-5 py-3 text-left flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-[#13131A] disabled:cursor-default"
              >
                <div className="min-w-0">
                  <span className={`text-[11px] font-medium ${style.text}`}>{style.label}</span>
                  <p className="font-mono text-xs text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                    {node.label}
                  </p>
                </div>
                {node.onClick && <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
