# Sistema de demandas de limpeza e manutencao

## Desenvolvimento local

Pre-requisitos:
- Docker Desktop em execucao
- Node.js

Configuracao local:

1. Copie `.env.example` para `.env.local` e mantenha `SUPABASE_SECRET_KEY` somente no servidor.
2. Execute `npm run supabase:start`.
3. Execute `npm run supabase:reset` para aplicar as migrations e os dados de teste.
4. Preencha `LOCAL_SUPERVISOR_NAME`, `LOCAL_SUPERVISOR_EMAIL` e `LOCAL_SUPERVISOR_PASSWORD` no `.env.local`.
5. Execute `npm run create:local-supervisor` para criar o primeiro supervisor local.
6. Execute `npm run dev` e abra `http://localhost:3000`.

O script do supervisor inicial recusa qualquer URL cujo host nao seja `127.0.0.1`.
Depois de cada `npm run supabase:reset`, crie novamente o supervisor. Para QR Codes
acessados por outros dispositivos, ajuste `APP_BASE_URL` para o endereco de rede
acessivel pelo celular.

## Fase 2

O login usa e-mail individual e senha. O cadastro publico do Supabase Auth fica
desativado; somente supervisores ativos podem gerenciar unidades, locais, QR
Codes e contas de funcionarios. O supervisor pode redefinir senhas iniciais e
desativar contas, mas nao pode alterar o proprio perfil nem desativar a propria
conta.

## Fase 3

Os QR Codes ativos abrem `/r/[qrToken]`, onde o solicitante registra limpeza ou
manutencao com descricao e foto. A foto e redimensionada para ate 1600 px,
convertida em JPEG e enviada abaixo de 800 KB para o bucket privado
`request-photos`. O acompanhamento em `/acompanhar/[trackingToken]` atualiza a
cada 10 segundos e permite cancelar somente enquanto o chamado estiver pendente.

O limite padrao e de 5 tentativas por local e IP anonimizado a cada 10 minutos.
O supervisor pode ajusta-lo em **Painel > Limite de envios**. O IP e protegido
por HMAC com `SUPABASE_SECRET_KEY` e nao e armazenado em texto. Em producao, o
proxy reverso deve definir ou sobrescrever `x-real-ip` ou `x-forwarded-for` com
o IP real do cliente; sem um endereco valido, o envio e recusado. Para ler QR
Codes pelo celular, ajuste `APP_BASE_URL` para o endereco de rede do computador.

## Fase 4

Funcionarios ativos entram em **Chamados**, onde a categoria permitida e
filtrada pelo RLS. Podem aceitar um chamado, registrar chegada, finaliza-lo com
descricao e foto, ou liberar um chamado aceito/em andamento de volta para a fila.
As transicoes sao verificadas no servidor e no banco; fotos privadas sao servidas
por uma rota autenticada do Next.js.

## Fase 5

**Chamados** pode ser instalado como PWA e abrir diretamente na fila. O service
worker atende notificacoes e cliques, mas nao armazena paginas nem dados
autenticados em cache. Cada aparelho ativa as notificacoes separadamente; novos
chamados e chamados liberados notificam apenas funcionarios ativos da categoria.
O supervisor recebe um unico alerta por periodo pendente quando o tempo definido
em `request_accept_alert_minutes` e ultrapassado. Inscricoes removidas no logout
ou recusadas como expiradas pelo servico push sao eliminadas.

Configure no `.env.local`:
- `NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY` e `WEB_PUSH_PRIVATE_KEY`: gere uma vez com
  `npx web-push generate-vapid-keys --json`; nao regenere depois de inscrever
  aparelhos.
- `WEB_PUSH_SUBJECT`: informe um `mailto:` de contato.
- `CRON_SECRET`: crie um segredo aleatorio longo para proteger o endpoint de alertas.

O endereco usado no celular deve ser HTTPS. Para testes locais, rode o Next e
`npm run alerts:watch` em terminais separados; o segundo chama o verificador a
cada minuto. Para testar no celular, use um tunel HTTPS como
`cloudflared tunnel --url http://localhost:3000`, permita a origem
`*.trycloudflare.com` no Next e acesse `/chamados` pelo endereco HTTPS. No iPhone,
adicione o site a Tela de Inicio antes de ativar notificacoes. Use dados ficticios
e encerre o tunel ao terminar.

Para validar o alerta sem esperar, altere temporariamente
`request_accept_alert_minutes` para `1` no Supabase Studio, crie um chamado e
deixe-o pendente por um minuto. O supervisor tambem precisa ativar notificacoes.

Comandos uteis:

```powershell
npm run dev
npm run lint
npm run build
npm run supabase:status
```
