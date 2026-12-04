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

## Teste manual de listagem e seleção

Cadastre duas casas com o mesmo nome e endereços diferentes. Volte para **Suas casas**, confira que o endereço permite distinguir cada entrada e abra uma casa de cada vez. Ao trocar, confira que só aparecem os dados da casa selecionada. A abertura consulta o backend, que exige um vínculo para servir os detalhes.

## Teste manual de edição de casa

Abra a mesma casa em duas abas autenticadas na instância da porta 8081. Em uma aba, clique em **Editar dados da casa**, altere o nome e deixe o complemento em branco. Salve e confirme que a segunda aba mostra o nome novo sem recarregar. Para validar conflito, comece uma edição nas duas abas antes de salvar. Salve a primeira e em seguida tente salvar a outra. A segunda deve manter o formulário aberto e avisar que a versão foi alterada.

A edição exige vínculo de Morador ou Morador criador e usa a versão HTTP da casa. A atualização entre abas usa WebSocket na instância do aplicativo. O repasse de eventos entre réplicas fica pendente.

## Teste manual de exclusão de casa

Na porta 8081, crie uma casa descartável e abra a mesma casa em duas abas. Clique em **Excluir casa** e confira o nome e os efeitos informados. Cancele e confirme que ela continua nas duas abas. Abra a confirmação novamente e clique em **Confirmar exclusão**. A casa deve sair da lista nas duas abas e continuar ausente ao recarregar.

O backend salva a audiência do evento de exclusão na mesma transação que remove a casa e seus vínculos. O dispatcher usa esse registro para avisar as sessões conectadas. Convites, compras, tarefas e manutenções ainda são jornadas futuras. As tabelas desses módulos devem referenciar a casa com exclusão em cascata.

## Teste manual de reenvio

Na porta 8081, abra **Moradores → Ver convites enviados**. Escolha um convite pendente ou expirado e confirme **Reenviar convite**. Confira a chegada de um novo e-mail. Na conta do destinatário, o link anterior deve estar indisponível e o novo deve mostrar a opção de aceite. Se o envio falhar, o aplicativo informa o erro e o convite anterior conserva seu estado.

## Teste manual de permissões

Na porta 8081, entre como Morador ou Morador criador e abra **Moradores**. Selecione outro participante com papel **Morador infantil** e confirme a promoção a **Morador**. Em outra sessão conectada à mesma casa, mantenha a lista **Moradores** aberta e confira a atualização do papel sem recarregar.

## Teste manual de remoção de morador

Na porta 8081, abra a casa com duas contas de teste, uma autorizada e outra vinculada. Em **Moradores**, solicite a remoção da segunda conta. Cancele a primeira tentativa para confirmar que ela continua com acesso. Confirme a segunda tentativa. A conta removida deve voltar à lista de casas sem a casa selecionada, e a conta autorizada deve continuar vendo os dados da casa. A ação não está disponível para o vínculo do criador nem para o próprio vínculo.

## Teste manual de saída voluntária

Use duas contas de teste vinculadas. Na conta que entrou por convite, abra **Moradores → Sair da casa**. Cancele a primeira tentativa e confirme a segunda. A casa deve sair da lista dessa conta. Na conta criadora, a casa deve continuar disponível, com os dados e os demais vínculos preservados. A conta criadora verá a indicação de que seu vínculo permanece enquanto a casa existir.
