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
acessivel pelo celular; a pagina `/r/[qrToken]` sera implementada na fase 3.

## Fase 2

O login usa e-mail individual e senha. O cadastro publico do Supabase Auth fica
desativado; somente supervisores ativos podem gerenciar unidades, locais, QR
Codes e contas de funcionarios. O supervisor pode redefinir senhas iniciais e
desativar contas, mas nao pode alterar o proprio perfil nem desativar a propria
conta.

Comandos uteis:

```powershell
npm run dev
npm run lint
npm run build
npm run supabase:status
```
