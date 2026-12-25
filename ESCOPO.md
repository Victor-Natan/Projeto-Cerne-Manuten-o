# Sistema de demandas de limpeza e manutenção

## Instruções para a IA
- Leia este arquivo inteiro antes de escrever código.
- Implemente **uma fase por vez**. Ao terminar, explique como testar e aguarde aprovação.
- Se algo não estiver definido aqui, pergunte antes de decidir.
- Interface e mensagens em português do Brasil. Código e nomes de tabelas em inglês.
- Nunca coloque chaves secretas no código ou no navegador. Use `.env.local` e mantenha um `.env.example`.
- Antes de instalar pacotes, confira a documentação atual das versões estáveis.

## Objetivo
Substituir o grupo de WhatsApp usado para pedir limpeza e manutenção por solicitações formais e rastreáveis, em 6 unidades.

## Stack
- Next.js (App Router) com TypeScript e Tailwind CSS
- Supabase: Postgres, Auth, Storage, Realtime e Row Level Security (RLS)
- Um único projeto web, responsivo
- Equipe usa como PWA instalável, com Web Push (chaves VAPID e service worker)

## Perfis
| Perfil | Acesso |
| --- | --- |
| Solicitante | Sem login, entra pelo QR Code |
| Limpeza | Login; vê só chamados de limpeza |
| Manutenção | Login; vê só chamados de manutenção |
| Supervisor | Login; vê todas as unidades e gerencia cadastros |

## Regras de negócio
1. Cada QR Code identifica um local ou objeto (ex.: "Sede Portão, sala 68"), preenchido automaticamente.
2. O solicitante escolhe a categoria, escreve a descrição e anexa foto (obrigatórias).
3. Status: `pending` → `accepted` → `on_site` → `completed`. Também há `cancelled`.
4. O chamado novo notifica todos os funcionários ativos da categoria.
5. O primeiro que aceitar fica com o chamado. O aceite deve ser **atômico** no banco (só atualiza se ainda estiver `pending`). Os demais deixam de vê-lo.
6. Finalizar exige foto e descrição do resultado.
7. O solicitante pode cancelar enquanto o status for `pending`.
8. O supervisor pode aceitar chamados para si.
9. Chamado sem aceite por 15 minutos (valor configurável) alerta o supervisor.
10. Ao concluir, o solicitante pode enviar um único feedback: nota de 0 a 5, em incrementos de 0,1, e motivo obrigatório de até 1000 caracteres. Feedback não pode ser editado.
11. O solicitante pode consultar a descrição e a foto do resultado, e voltar aos links de chamados enviados pelo mesmo QR Code no aparelho usado para abrir o formulário.
12. O feedback só é visível ao solicitante pelo token de acompanhamento e ao supervisor; funcionários sem perfil de supervisor não o consultam.

## Telas
**Público**
- `/r/[qrToken]`: formulário e links dos chamados enviados anteriormente pelo mesmo QR Code, guardados localmente no aparelho.
- `/acompanhar/[trackingToken]`: status atualizado a cada 10 segundos, botão de cancelar e, após a conclusão, descrição e foto do serviço. Permite enviar feedback uma única vez; após o envio, mostra a avaliação registrada.

**Equipe**
- `/login`
- `/chamados`: pendentes e meus chamados, em tempo real.
- `/chamados/[id]`: aceitar, marcar "no local", finalizar.

**Supervisor**
- `/painel`: todos os chamados, com filtros por unidade, categoria, status e período no fuso `America/Sao_Paulo`, paginação e média das avaliações dos chamados filtrados (sem contar os não avaliados).
- `/painel/chamados/[id]`: descrição e foto da abertura e do resultado, responsável, horários e feedback.
- `/painel/cadastros`: unidades, locais (com geração e impressão de QR Code) e funcionários.
- Exportação dos chamados em Excel e PDF, incluindo todos os status e respeitando os filtros ativos, com descrições, avaliação e miniaturas das fotos disponíveis. Textos informados por usuários não podem ser interpretados como fórmulas no Excel.

## Diretrizes visuais
- Aplicar a identidade visual em todas as telas: azul `#1D4ED8`, fundo `#F1F5F9`, cartões claros arredondados e contraste adequado nos dois temas.
- Manter a alternância entre tema claro e escuro, com preferência salva no aparelho.
- No painel, usar navegação lateral em telas grandes e menu recolhível no celular; adaptar filtros, indicadores e chamados para telas estreitas.
- Na equipe, destacar cada status com uma etiqueta colorida e manter ações fáceis de tocar, com alvos de pelo menos 44 px.
- A impressão do QR Code deve mostrar somente título, código, instrução, unidade e local, sem navegação ou URL extensa.

## Modelo de dados
- `units`: id, name, active
- `locations`: id, unit_id, name, qr_token (único), active
- `profiles`: id (auth.users), name, role (`cleaning`, `maintenance`, `supervisor`), active
- `requests`: id, location_id, category, description, photo_path, status, tracking_token (único), assigned_to, result_description, result_photo_path, created_at, accepted_at, on_site_at, completed_at, cancelled_at
- `request_feedback`: request_id (único por chamado), rating (0 a 5, no máximo uma casa decimal), reason (obrigatório, até 1000 caracteres), created_at
- `push_subscriptions`: id, profile_id, endpoint, keys
- `settings`: key, value

## Segurança
- RLS ativa em todas as tabelas.
- O público não acessa as tabelas diretamente: criação, consulta e cancelamento passam por rotas no servidor que validam o token.
- Tokens aleatórios e não sequenciais.
- Bucket de fotos privado. Rotas do servidor validam o acesso do funcionário ou o token de acompanhamento antes de servir as fotos.
- Aceitar apenas imagens, comprimir no navegador e limitar o tamanho no servidor.
- Limitar a frequência de envios do formulário público.

## Fases
1. Projeto, Supabase, migrations, RLS e dados de teste.
2. Cadastros do supervisor e QR Codes.
3. Formulário público e acompanhamento.
4. Login, lista de chamados, aceite e finalização.
5. PWA, notificações e alerta de atraso.
6. Resultado do serviço no acompanhamento, histórico local dos links por QR Code, feedback único e imutável, painel e exportações Excel/PDF com fotos.
7. Testes, revisão de segurança e publicação.

## Fora da versão 1
Chat, estoque, manutenção preventiva, indicadores avançados e app nativo.

## Critérios de aceite
- Um chamado aberto pelo QR Code aparece para a equipe certa em poucos segundos.
- Dois aceites simultâneos resultam em um único responsável.
- Não é possível finalizar sem foto e descrição.
- Um funcionário não vê chamados da outra categoria.
- Funciona em Android e iPhone (iOS 16.4 ou mais recente, com o app na tela inicial).

**Comece pela fase 1.**
