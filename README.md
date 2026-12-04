# House Manager Web

Frontend React.js com Vite. A entrega inicial implementa a sessão web de BT-PLAT-001. A tela Entrar segue a referência visual da vault. O navegador mantém o cookie HttpOnly do backend e a aplicação mantém o token CSRF em memória.

## Desenvolvimento

1. Configure PostgreSQL e um cliente OIDC de teste conforme o README do backend. No backend, defina `APP_WEB_ENABLED=true` e `SESSION_COOKIE_SECURE=false` para HTTP local.
2. Registre no provedor o callback `http://localhost:5173/login/oauth2/code/house-manager`.
3. Execute `npm ci` e `npm run dev`. Abra `http://localhost:5173`. O Vite encaminha API, autorização e callback para `http://localhost:8080`. Para mudar o destino, defina `BACKEND_URL` em `.env.local`.

## Build e execução na mesma origem

Execute `npm run build`. Disponibilize o conteúdo de `dist` na mesma origem de `/api`, `/oauth2` e `/login`, com `APP_WEB_ENABLED=true` no backend. Para o Spring servir o bundle diretamente, defina `SPRING_WEB_RESOURCES_STATIC_LOCATIONS` como a URI de arquivo absoluta do diretório `dist`, com barra final. No Windows, use o formato `file:///C:/caminho/house-manager-web/dist/`. Atualize o callback do provedor para essa origem. Em HTTPS, mantenha o cookie seguro.

## Verificação da sessão

Execute `npx playwright install chromium` na primeira execução e `npm test`. Se houver Microsoft Edge instalado, pode-se usar `PLAYWRIGHT_CHANNEL=msedge` para usar esse navegador. Os testes simulam as respostas do backend e a transição pelo OIDC.

Para validar manualmente com o backend e o provedor reais, abra em janela privada, clique em **Entrar**, autentique com uma conta de teste, confira a saudação e recarregue a página. Clique em **Sair** e confirme o retorno à tela Entrar. Para exercitar a expiração, defina `SESSION_TIMEOUT=1m` no backend, autentique e aguarde mais de um minuto sem requisições antes de recarregar.

A verificação da entrega passou no build, nos três cenários Playwright e nos seis testes de sessão Spring. O Spring também serviu o bundle, retornou 401 sem sessão e redirecionou o início do login usando um emissor de teste. O login manual com o provedor e o banco reais continua pendente.

## Teste manual de criação de casa

1. Entre com uma conta de teste que ainda não tenha casas, abra **Criar casa** e tente enviar o formulário vazio. Confira a mensagem no campo do nome.
2. Informe só o nome e salve. Confira a confirmação e a abertura automática da primeira casa. Recarregue a página para confirmar a persistência.
3. Cadastre uma segunda casa com logradouro e número. Tente cadastrar o mesmo endereço com diferenças de acentos, caixa e espaços. Confira a mensagem de duplicidade e a ausência de uma terceira casa na lista.
4. Cadastre um endereço parcial e confirme que o sistema aceita a gravação.

A jornada corresponde à HU-CASA-001 e aplica na criação a validação da HU-CASA-002.# house-manager-web
