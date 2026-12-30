const DATA_CLASS_PT: Record<string, string> = {
  'Email addresses': 'Endereços de e-mail',
  'Passwords': 'Senhas',
  'Usernames': 'Nomes de usuário',
  'Names': 'Nomes completos',
  'Phone numbers': 'Telefones',
  'Physical addresses': 'Endereços físicos',
  'IP addresses': 'Endereços IP',
  'Dates of birth': 'Datas de nascimento',
  'Genders': 'Gênero',
  'Geographic locations': 'Localização geográfica',
  'Social media profiles': 'Perfis sociais',
  'Payment histories': 'Histórico de pagamentos',
  'Credit cards': 'Cartões de crédito',
  'Credit card CVV': 'CVV de cartão',
  'Bank account numbers': 'Contas bancárias',
  'Social security numbers': 'Documentos fiscais (SSN)',
  'Government issued IDs': 'Documentos governamentais',
  'Security questions and answers': 'Perguntas de segurança',
  'Password hints': 'Dicas de senha',
  'Auth tokens': 'Tokens de autenticação',
  'API keys': 'Chaves de API',
  'Private messages': 'Mensagens privadas',
  'Employers': 'Empregadores',
  'Job titles': 'Cargos',
  'Website activity': 'Atividade de navegação',
  'Browser user agent details': 'Dados de navegador',
  'Device information': 'Informações de dispositivo',
  'Purchases': 'Histórico de compras',
  'Financial transactions': 'Transações financeiras',
  'Account balances': 'Saldos de conta',
  'Education levels': 'Escolaridade',
  'Income levels': 'Faixa de renda',
  'Marital statuses': 'Estado civil',
  'Spoken languages': 'Idiomas',
  'Time zones': 'Fusos horários',
  'Avatars': 'Avatares / Fotos',
  'Photos': 'Fotografias',
  'Biometric data': 'Dados biométricos',
  'Passport numbers': 'Números de passaporte',
  'Driver\'s licenses': 'CNH / Habilitação',
  'Partial credit card data': 'Dados parciais de cartão',
  'Historical passwords': 'Senhas antigas',
  'Salutation': 'Tratamento',
  'Bios': 'Biografias',
  'Chat logs': 'Registros de chat',
  'Email messages': 'Mensagens de e-mail',
  'Health records': 'Registros médicos',
  'License plates': 'Placas de veículos',
  'MAC addresses': 'Endereços MAC',
  'Nationalities': 'Nacionalidades',
  'Nicknames': 'Apelidos',
  'Instant messenger identities': 'Mensageiros instantâneos',
  'Cellular network names': 'Operadoras móveis',
  'IMEI numbers': 'Números IMEI',
  'IMSI numbers': 'Números IMSI',
  'Audio recordings': 'Gravações de áudio',
  'Astrological signs': 'Signos',
  'Browsing histories': 'Histórico de navegação',
  'Buying preferences': 'Preferências de compra',
  'Company sizes': 'Porte da empresa',
  'Customer feedback': 'Avaliações',
  'Debt amounts': 'Valores de dívida',
  'Deceased statuses': 'Status de óbito',
  'Device usage tracking data': 'Rastreamento de uso',
  'Drinking habits': 'Hábitos de consumo',
  'Ethnicity': 'Etnia',
  'Family members\' names': 'Nomes de familiares',
  'Family plans': 'Planos familiares',
  'Family structure': 'Estrutura familiar',
  'Financial investments': 'Investimentos financeiros',
  'Flight details': 'Detalhes de voos',
  'Fuel consumption': 'Consumo de combustível',
  'Home ownership statuses': 'Posse de imóvel',
  'Home value': 'Valor de imóvel',
  'Insurance policies': 'Apólices de seguro',
  'Login histories': 'Histórico de logins',
  'Mailing lists': 'Listas de e-mail',
  'Medical conditions': 'Condições médicas',
  'Net worths': 'Patrimônio estimado',
  'Occupations': 'Profissões',
  'Parenting plans': 'Planos familiares',
  'Payment methods': 'Métodos de pagamento',
  'Personal descriptions': 'Descrições pessoais',
  'Personal interests': 'Interesses pessoais',
  'PINs': 'PINs',
  'Political donations': 'Doações políticas',
  'Political views': 'Visões políticas',
  'Profile photos': 'Fotos de perfil',
  'Recovery email addresses': 'E-mails de recuperação',
  'Relationship statuses': 'Estado de relacionamento',
  'Religions': 'Religião',
  'Rewards program balances': 'Saldo de pontos',
  'School grades (class levels)': 'Ano escolar',
  'SMS messages': 'Mensagens SMS',
  'Smoking habits': 'Hábitos de fumo',
  'Support tickets': 'Chamados de suporte',
  'Survey results': 'Respostas de pesquisa',
  'Taxation records': 'Registros fiscais',
  'Travel habits': 'Hábitos de viagem',
  'Utility bills': 'Contas de consumo',
  'Vehicle details': 'Detalhes de veículos',
  'Work habits': 'Hábitos de trabalho',
  'Years of birth': 'Anos de nascimento',
  'Years of professional experience': 'Anos de experiência',
};

export function translateDataClass(key: string): string {
  return DATA_CLASS_PT[key] || key;
}

export function formatNumberPt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('pt-BR').format(value);
}

export function formatCompactPt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} bi`;
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  }
  return value.toLocaleString('pt-BR');
}

export function formatDatePt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [, y, m, d] = match;
    return `${d}/${m}/${y}`;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('pt-BR');
}

export function formatDateTimePt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function sha1HexUpper(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function detectQueryType(
  raw: string,
): 'email' | 'ip' | 'domain' | 'username' {
  const value = raw.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'email';
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value) || value.includes(':')) return 'ip';
  const stripped = value
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
    .replace(/\.$/, '');
  if (/^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(stripped)) return 'domain';
  return 'username';
}

export function safeExternalHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
