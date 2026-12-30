# Arquitetura

## Origem e design

Projeto exportado do Google AI Studio (React 19 + Vite 8 + Tailwind 4 no cliente; Express 4 em `server.ts`). O código e o visual originais são preservados; a atualização mantém o estilo OathNet escuro e altera a camada de autenticação sem apagar dados existentes.

## Frontend

- `src/App.tsx` contém as seções (overview, catálogo, e-mail, senha, domínio, IP, username, monitoramento, API e perfil), alternadas por estado, sem roteador; única rota `/`.
- Firebase Auth/Google deixa de ser fonte de sessão. O login ativo é o sistema de contas mantido pelo app, somente com username e senha; Gmail, confirmação por e-mail e Google não aparecem no fluxo.
- `AuthModal.tsx` faz cadastro/login e, no cadastro, confirma a senha. Depois de credenciais válidas, `PinGate.tsx` apresenta modal que não pode ser dispensado: criação/confirmacão de PIN após cadastro e validação de PIN em cada login.
- O keypad usa botões 1–4, 5–8 e 9 centralizado conforme especificado. O estado do PIN permanece apenas em memória durante a interação.
- O cliente guarda o token temporário de desafio somente durante a etapa do PIN; a sessão normal de sete dias só é recebida após PIN correto. Em recarga durante desafio, o usuário pode reiniciar login; o app nunca libera o dashboard com um token de desafio.
- A pesquisa pendente é preservada quando visitante abre o modal de login e só executada depois de credenciais e PIN validados.
- `ProfileView.tsx` mostra username/plano e permite editar username/senha e excluir conta; não contém campos nem fluxos de Google, Gmail ou código de e-mail.
- Watchlist e histórico são lidos/salvos por API autenticada do próprio banco. O catálogo global público permanece navegável sem conta. Dados antigos do Firebase/Firestore não são apagados, mas não são importados automaticamente para contas locais.
- O build do Vite gera `dist/`, incluindo `dist/src/assets` (imagens referenciadas por caminho absoluto).

## Backend (`server.ts`)

- Express serve `/api/*` e os arquivos estáticos de `dist/` (com fallback para `index.html`).
- Consultas OSINT: HIBP/XposedOrNot (e-mails e catálogo), Pwned Passwords (senha, enviando somente prefixo), DNS via dns.google, ip-api/RDAP/crt.sh e checagem de username em plataformas públicas.
- Cadastro exige username e senha compatíveis com a política; login autentica com o nome de usuário. Senhas continuam usando hash scrypt com salt individual e comparação em tempo constante.
- Endpoints de PIN aceitam somente tokens de desafio de curta duração, separados por etapa `pin_setup` e `pin_verify`. Hash do PIN usa salt individual e scrypt; tentativas são limitadas/bloqueadas no servidor.
- Tokens assinados HMAC carregam escopo e expiração. `requireBearerAuth` aceita exclusivamente sessão app com PIN verificado e confirma a identidade no banco; nenhum endpoint de pesquisa pode aceitar um token de desafio.
- Todas as APIs que executam consulta OSINT exigem `requireBearerAuth`; catálogo público e health check permanecem públicos. Rotas de perfil, senha, monitoramento e histórico também exigem sessão completa.
- Endpoints de código e troca de e-mail, envio SMTP/Resend/Gmail e login Google deixam de participar do produto. Estruturas antigas de e-mail podem continuar no esquema sem uso para migração não destrutiva.

## Banco de dados (`db.ts`)

- MySQL gerenciado (`DATABASE_URL`, TLS obrigatório), pool mysql2 com reciclagem de conexões ociosas.
- Migração de inicialização idempotente e aditiva: `users.username` único e normalizado; `pin_hash`, contador de tentativas e bloqueio temporário; coluna `email` existente passa a aceitar `NULL` para contas novas sem e-mail. Dados e IDs antigos permanecem.
- Novas contas usam `email = NULL`, senha hash e PIN inicialmente ausente; são liberadas para as APIs de pesquisa apenas depois da configuração do PIN.
- Contas locais históricas e seus registros dependentes não são apagados. Campos/tabelas legados de verificação por e-mail ficam inativos, para compatibilidade e eventual migração posterior.
- Tabelas `users`, `verification_codes`, `watchlist`, `history`, `app_settings` e pedidos temporários antigos podem estar presentes; `watchlist` e `history` usam FK com exclusão em cascata.
- Segredo de assinatura de sessão permanece persistido em `app_settings` na primeira execução.

## Testes e segurança

- Testes HTTP de autenticação, PIN, bloqueio de tentativas e proteção das rotas rodam via `manus-webdev-test` com banco isolado, nunca no MySQL gerenciado compartilhado.
- Não registrar PIN/senha ou tokens em logs. Mensagens de login não devem revelar se um username existe.
- Como não há e-mail de recuperação, a interface de cadastro deve informar que perder senha/PIN implica não conseguir recuperar a conta pelo fluxo do app.

## Implantação

- `Dockerfile` multi-estágio: instala dependências, `vite build`, empacota `server.ts` com esbuild para `server.js`; imagem final só com dependências de produção.
- Health check público: `GET /api/health`.
- Hospedagem Autoscale (on-demand) na plataforma Manus; sem estado no sistema de arquivos do container.
- Não há cobrança/assinaturas. O plano mostrado no perfil é “Gratuito” até que um sistema de planos seja integrado.
