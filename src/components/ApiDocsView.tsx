import { useState } from 'react';
import { Play, Copy, Check, Loader2 } from 'lucide-react';
import { authFetch } from '../utils/authFetch';

interface ApiEndpointDoc {
  id: string;
  method: 'GET';
  path: string;
  title: string;
  description: string;
  paramName?: string;
  exampleValue?: string;
  source: string;
}

const ENDPOINTS: ApiEndpointDoc[] = [
  {
    id: 'breaches',
    method: 'GET',
    path: '/api/breaches',
    title: 'Catálogo global de vazamentos',
    description: 'Retorna todos os incidentes públicos indexados, tendência anual e estatísticas agregadas.',
    source: 'Have I Been Pwned API v3',
  },
  {
    id: 'email',
    method: 'GET',
    path: '/api/check-email',
    title: 'Consulta de e-mail',
    description: 'Cruza o endereço consultado em bases públicas de vazamento, enriquece metadados e verifica registros MX.',
    paramName: 'email',
    exampleValue: 'test@example.com',
    source: 'XposedOrNot + HIBP + DoH',
  },
  {
    id: 'password',
    method: 'GET',
    path: '/api/check-password',
    title: 'Range k-Anonimato de senhas',
    description: 'Recebe apenas os 5 primeiros caracteres do hash SHA-1 e devolve sufixos com padding.',
    paramName: 'prefix',
    exampleValue: '7C4A8',
    source: 'Pwned Passwords Range API',
  },
  {
    id: 'domain',
    method: 'GET',
    path: '/api/domain-recon',
    title: 'Reconhecimento de domínio',
    description: 'Retorna registros DNS (A, AAAA, MX, NS, TXT, DMARC), postura SPF/DMARC, RDAP, subdomínios e incidentes.',
    paramName: 'domain',
    exampleValue: 'adobe.com',
    source: 'Cloudflare DoH + RDAP + crt.sh',
  },
  {
    id: 'ip',
    method: 'GET',
    path: '/api/ip-intel',
    title: 'Inteligência de IP público',
    description: 'Identifica ASN, provedor, organização, geolocalização aproximada e DNS reverso (PTR).',
    paramName: 'ip',
    exampleValue: '1.1.1.1',
    source: 'ipwho.is + Cloudflare PTR',
  },
  {
    id: 'username',
    method: 'GET',
    path: '/api/username-check',
    title: 'Busca de nome de usuário',
    description: 'Consulta disponibilidade e metadados públicos em GitHub, GitLab, Dev.to, Hacker News, Keybase e Reddit.',
    paramName: 'username',
    exampleValue: 'torvalds',
    source: 'APIs públicas oficiais',
  },
];

export function ApiDocsView() {
  const [selectedId, setSelectedId] = useState(ENDPOINTS[3].id);
  const [paramValue, setParamValue] = useState(ENDPOINTS[3].exampleValue || '');
  const [lang, setLang] = useState<'curl' | 'js'>('curl');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [responseText, setResponseText] = useState<string | null>(null);
  const [statusCode, setStatusCode] = useState<number | null>(null);

  const active = ENDPOINTS.find((e) => e.id === selectedId) || ENDPOINTS[0];
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const queryString =
    active.paramName && paramValue.trim()
      ? `?${active.paramName}=${encodeURIComponent(paramValue.trim())}`
      : '';
  const fullPath = `${active.path}${queryString}`;
  const requiresAuth = active.id !== 'breaches';

  const snippet =
    lang === 'curl'
      ? `curl -s ${requiresAuth ? '-H "Authorization: Bearer <sessao-validada-apos-PIN>" ' : ''}"${origin}${fullPath}" | jq`
      : `const res = await fetch("${fullPath}"${requiresAuth ? ', { headers: { Authorization: "Bearer <sessao-validada-apos-PIN>" } }' : ''});\nconst data = await res.json();\nconsole.log(data);`;

  const handleSelect = (ep: ApiEndpointDoc) => {
    setSelectedId(ep.id);
    setParamValue(ep.exampleValue || '');
    setResponseText(null);
    setStatusCode(null);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleTest = async () => {
    setLoading(true);
    setResponseText(null);
    setStatusCode(null);
    try {
      const res = await authFetch(fullPath);
      setStatusCode(res.status);
      const data = await res.json();
      const preview = JSON.stringify(data, null, 2);
      setResponseText(
        preview.length > 6000 ? `${preview.slice(0, 6000)}\n\n... (resposta truncada para visualização)` : preview,
      );
    } catch {
      setResponseText('Erro ao executar requisição para o endpoint.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          API de inteligência
        </h1>
        <p className="text-sm text-zinc-500 dark:text-[#8E8EA0] mt-1">
          O catálogo global é público. As consultas de e-mail, senha, domínio, IP e username exigem
          uma sessão autenticada após validar o PIN; envie-a no cabeçalho Authorization: Bearer.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Endpoint selector list */}
        <div className="lg:col-span-4 rounded-xl border theme-border theme-surface overflow-hidden divide-y divide-zinc-100 dark:divide-[#191922]">
          {ENDPOINTS.map((ep) => {
            const isActive = ep.id === active.id;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => handleSelect(ep)}
                className={`w-full text-left px-4 py-3.5 transition-colors ${
                  isActive
                    ? 'bg-zinc-100 dark:bg-[#15151C]'
                    : 'hover:bg-zinc-50 dark:hover:bg-[#111117]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {ep.method}
                  </span>
                  <span className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate">
                    {ep.path}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-[#8E8EA0] mt-1">{ep.title}</p>
              </button>
            );
          })}
        </div>

        {/* Interactive Explorer */}
        <div className="lg:col-span-8 space-y-5">
          <div className="rounded-xl border theme-border theme-surface p-6 space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-[#8E8EA0]">
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {active.method}
                </span>
                <span className="font-mono text-zinc-900 dark:text-zinc-100">{active.path}</span>
                <span aria-hidden="true">·</span>
                <span>{active.source}</span>
              </div>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mt-1.5">
                {active.title}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                {active.description}
              </p>
            </div>

            {/* Parameter input + Test button */}
            <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-zinc-100 dark:border-[#191922]">
              {active.paramName ? (
                <div className="flex-1 flex items-center rounded-lg border border-zinc-200 dark:border-[#272733] bg-zinc-50 dark:bg-[#070709] overflow-hidden">
                  <span className="px-3 py-2 text-xs font-mono text-zinc-500 dark:text-[#8E8EA0] border-r border-zinc-200 dark:border-[#272733] shrink-0">
                    {active.paramName}=
                  </span>
                  <input
                    type="text"
                    value={paramValue}
                    onChange={(e) => setParamValue(e.target.value)}
                    placeholder={active.exampleValue}
                    className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex-1 px-3 py-2 text-xs font-mono text-zinc-500 dark:text-[#8E8EA0] rounded-lg border border-zinc-200 dark:border-[#272733] bg-zinc-50 dark:bg-[#070709] flex items-center">
                  Sem parâmetros obrigatórios
                </div>
              )}
              <button
                type="button"
                onClick={() => void handleTest()}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Executando</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Testar ao vivo</span>
                  </>
                )}
              </button>
            </div>

            {/* Code snippet */}
            <div className="rounded-lg border theme-border bg-zinc-950 text-zinc-100 overflow-hidden">
              <div className="px-4 py-2 border-b border-zinc-800 flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLang('curl')}
                    className={`px-2.5 py-1 text-xs rounded transition-colors ${
                      lang === 'curl' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    cURL
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('js')}
                    className={`px-2.5 py-1 text-xs rounded transition-colors ${
                      lang === 'js' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    JavaScript
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap break-all">
                <code>{snippet}</code>
              </pre>
            </div>

            {/* Live response output */}
            {responseText !== null && (
              <div className="rounded-lg border theme-border bg-zinc-950 text-zinc-200 overflow-hidden">
                <div className="px-4 py-2 border-b border-zinc-800 flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Resposta ao vivo</span>
                  {statusCode !== null && (
                    <span
                      className={`font-mono font-medium ${
                        statusCode >= 200 && statusCode < 300
                          ? 'text-emerald-400'
                          : 'text-red-400'
                      }`}
                    >
                      HTTP {statusCode}
                    </span>
                  )}
                </div>
                <pre className="p-4 max-h-80 overflow-auto text-[11.5px] font-mono leading-relaxed">
                  <code>{responseText}</code>
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
