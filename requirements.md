# VigiaOSINT — Requisitos

Plataforma de OSINT e monitoramento de vazamentos de dados, migrada do AI Studio e hospedada no Manus com o código e o visual originais preservados.

## Páginas e recursos

- Página inicial com apresentação da plataforma, destaques dos recursos e busca automática que reconhece e-mail, URL/domínio, IP ou username.
- Consulta de e-mail: em quais vazamentos o endereço aparece, com detalhes de cada incidente.
- Checagem de senha por k-anonimato (Pwned Passwords); a senha completa nunca vai ao servidor.
- Reconhecimento de domínio com DNS (A, AAAA, MX, TXT, NS) e IP intel com localização, provedor e reverse DNS.
- Busca de username em redes sociais e plataformas públicas.
- Catálogo global de vazamentos com estatísticas, linha do tempo, filtros e grafo de entidades.
- O visitante pode conhecer o site e o catálogo público sem conta, mas não pode executar consultas OSINT nem acessar o dashboard. Uma tentativa de pesquisa abre login/cadastro e preserva a consulta para retomada somente depois da autenticação completa, incluindo PIN.
- As consultas reais de e-mail, senha, domínio, IP, username e busca automática exigem autenticação com PIN verificado tanto na interface quanto no backend. Não basta esconder a tela no cliente.
- Cadastro e acesso usam exclusivamente nome de usuário e senha; não pedir nem exigir e-mail, não enviar código por e-mail e não oferecer login Google.
- Nome de usuário único, entre 3 e 32 caracteres, com letras ASCII, números, ponto, hífen ou sublinhado; comparação sem distinção entre maiúsculas e minúsculas.
- A senha tem entre 8 e 128 caracteres e exige ao menos uma letra maiúscula, uma minúscula, um número e um caractere especial. O cadastro pede a senha duas vezes e rejeita divergência; o servidor também valida a política.
- Imediatamente após o cadastro, um modal bloqueante exige criar e confirmar um PIN numérico de seis dígitos, usando o teclado visual fixo: 1–4 na primeira linha, 5–8 na segunda e 9 centralizado na terceira.
- Todo login válido por usuário/senha abre o modal bloqueante do PIN. Dashboard, pesquisas e APIs protegidas só são liberados depois de validar o PIN correto.
- O PIN nunca é salvo em texto puro nem em Secrets globais: guardar apenas um hash individual com salt no banco e limitar tentativas inválidas.
- Lista de monitoramento e histórico de consultas salvos na conta; seletor de tema e documentação da API.
- Área Perfil acessível apenas após PIN verificado: exibe nome de usuário e plano, permite editar o nome de usuário e a senha com reautenticação, e permite excluir a própria conta após confirmar a senha atual.

## Contas e dados

- Contas, hashes de senha, PINs em hash, lista de monitoramento e histórico ficam no MySQL gerenciado, fora do sistema de arquivos efêmero do container.
- Alterações de esquema são aditivas e não apagam IDs, contas locais ou dados dependentes já existentes. Campos de e-mail e tabelas de verificação legados podem permanecer para compatibilidade, mas não são solicitados nem usados pelo novo fluxo.
- Autenticação por senha só cria um desafio temporário; um token de sessão normal só é emitido depois da configuração/validação do PIN. APIs de pesquisa recusam tokens de desafio.
- Excluir conta exige autenticação e senha atual; a exclusão remove usuário, lista, histórico e dados locais dependentes em cascata. O mesmo nome de usuário pode ser registrado novamente depois.
- Sem e-mail, não existe recuperação por e-mail. Se o usuário esquecer a senha ou o PIN, o app não oferece recuperação automática; essa limitação deve aparecer claramente na interface de cadastro.
- O Google deixa de ser uma forma de login. Os dados legados no Firestore não são apagados por esta alteração, mas contas exclusivamente Google não terão acesso a eles pelo novo fluxo.
- Não há sistema de cobrança ou assinatura integrado no momento; o perfil informa o plano como Gratuito e não oferece compra/upgrade.
