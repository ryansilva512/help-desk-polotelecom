# Polo Desk

MVP vertical de uma central de atendimento SaaS multi-organização, com autenticação, RBAC, clientes, contatos, equipes, catálogo, chamados, timeline, comentários públicos e internos, anexos verificados, SLA e auditoria.

## Requisitos

- Node.js 24 LTS e pnpm 10.33;
- Docker Desktop ou Docker Engine com Compose atualizado;
- Linux AMD64 no alvo de produção.

O banco está fixado na imagem oficial Oracle MySQL Community Server 8.4.12 e no digest aprovado. Banco, testes de integração e restauração utilizam exatamente a mesma referência imutável.

## Executar em desenvolvimento

```bash
docker compose up --build --watch
```

Se o `.env` ainda não existir, copie `.env.example` para `.env` antes de rodar o comando.

O Compose aplica as migrations versionadas e o seed antes de liberar aplicação e worker.

A aplicação usa Turbopack para compilar as rotas. A opção `--watch` sincroniza os arquivos editados com o contêiner para atualizar a aplicação ao salvar. O cache `.next` fica em um volume próprio e é reaproveitado entre reinícios.

Se o projeto já estiver rodando em segundo plano, use `docker compose watch --no-up app` para ativar a sincronização no terminal atual.

- Aplicação: http://localhost:3000
- Mailpit: http://localhost:8025
- MinIO: http://localhost:9001

Contas demonstrativas, somente em desenvolvimento:

| Perfil | E-mail | Senha inicial |
| --- | --- | --- |
| Administrador | `admin@polo.local` | valor de `DEMO_ADMIN_PASSWORD` |
| Técnico | `tecnico@polo.local` | valor de `DEMO_TECH_PASSWORD` |
| Solicitante | `solicitante@polo.local` | valor de `DEMO_REQUESTER_PASSWORD` |

Para testar o antivírus localmente:

```bash
CLAMAV_ENABLED=true docker compose --profile antivirus up --build --watch
```

O profile é opcional em desenvolvimento para não penalizar máquinas menores. `CLAMAV_ENABLED=true` faz os uploads usarem o container iniciado pelo profile. Em produção, `CLAMAV_ENABLED=true` e `CLAMAV_REQUIRED=true` são obrigatórios; indisponibilidade ou falha do scanner bloqueia o upload.

### Rodar o Next.js diretamente no Windows

Use esta opção para desenvolver com o Next.js no Windows e manter o MySQL, o MinIO, o Mailpit e o worker no Docker. Os endereços locais do `.env.example` já apontam para os serviços publicados pelo Compose.

```powershell
docker compose stop app
docker compose up --build -d worker mailpit
pnpm install --frozen-lockfile
pnpm dev --hostname localhost --port 3000
```

A aplicação continua em [http://localhost:3000](http://localhost:3000). Para voltar ao modo Docker, encerre `pnpm dev` com `Ctrl+C` e rode `docker compose up --build --watch`.

## Importar clientes de uma planilha

A importação do arquivo `dados_clientes (1).xls` usa as abas **Informações**, **Endereços** e **Contatos**. O arquivo contém dados OOXML, apesar da extensão `.xls`. O leitor usa apenas a biblioteca padrão do Python 3, disponível na máquina que executa a importação; a aplicação não depende de Python.

Execute primeiro a simulação, informando a organização e um operador ativo com permissão de gerenciar clientes:

```bash
pnpm exec tsx scripts/import-clients.ts --file "dados_clientes (1).xls" --organization UUID_DA_ORGANIZACAO --actor-email EMAIL_DO_ADMINISTRADOR
```

Após conferir o resumo e fazer um backup, repita com `--apply`. A gravação usa uma única transação, registra auditoria e permite repetir o mesmo arquivo sem duplicar os cadastros. Documentos compartilhados são agrupados em um cliente com unidades para os nomes distintos; `--duplicates pending` mantém esses grupos fora da importação para revisão.

Cada linha da aba **Contatos** mantém seu próprio cadastro, mesmo quando nomes ou telefones se repetem. Os valores originais de todas as colunas e linhas ficam preservados nas observações dos clientes e contatos, inclusive campos sem correspondência direta no cadastro. Não são criadas contas de acesso ao portal. A tela **Clientes e contatos** oferece busca, paginação e consulta das informações completas. A planilha e os backups locais ficam fora do Git e das imagens Docker.

## Produtos, categorias e técnico inicial

Em **Configurações**, as abas **Categorias** e **Subcategorias** mantêm cadastros únicos, reutilizáveis em vários produtos. Nome, status e equipe padrão são compartilhados em todos os vínculos. Ao criar ou editar uma subcategoria, selecione uma ou mais categorias às quais ela pertence. Os dois cadastros não possuem campo de descrição. Na aba **Produtos**, **Gerenciar classificação** permite escolher as categorias e marcar, dentro de cada uma, somente suas subcategorias associadas. A mesma subcategoria pode pertencer a Agente e Supervisor, com seleções diferentes por produto. Desmarcar um vínculo do produto não apaga o cadastro nem altera chamados antigos.

Os seletores de categorias e subcategorias oferecem **Selecionar todas** e **Desmarcar todas**, respeitando a busca e os registros inativos. Para retirar uma categoria do cadastro de uma subcategoria, remova antes os vínculos correspondentes nos produtos. A migration `0005_subcategory-categories.sql` aproveita as associações já configuradas, inclusive os níveis adicionais. Cadastros antigos sem associação identificável ficam sinalizados para edição, sem vínculos inventados; as descrições antigas permanecem armazenadas por compatibilidade.

Cadastre pelo menos uma categoria e uma subcategoria para habilitar a gestão dos produtos. **Novo produto** cadastra nome e status e abre os vínculos quando os catálogos estão preparados; **Editar produto** altera somente os dados do produto. **Tipos de chamado** e **Prioridades** continuam em abas próprias.

Na abertura de um chamado, selecione **Produto ou serviço**, **Categoria** e, se souber, os detalhamentos exibidos progressivamente. É possível parar em qualquer categoria; **Não sei detalhar / Manter categoria anterior** mantém a escolha do nível anterior. Trocar produto ou categoria limpa apenas os níveis dependentes, preservando o restante do formulário. Categorias antigas sem grupo ficam em **Sem produto associado**. Produtos, categorias e ramos inativos ficam indisponíveis para novos chamados, preservando o histórico dos chamados existentes. Quem pode atribuir chamados também pode selecionar uma equipe inicial e, opcionalmente, um de seus técnicos ativos. Trocar a equipe limpa o técnico selecionado.

A migration `0002_category-groups.sql` cria os grupos e organiza as categorias existentes no grupo **Geral**, sem alterar seus IDs nem os vínculos dos chamados. Novas instalações devem executar as migrations antes do seed, como no fluxo do Docker Compose.

As migrations `0003_shared-category-parents.sql` e `0004_classification-catalog.sql` separam os cadastros dos vínculos por produto. A árvore existente é convertida preservando IDs, níveis adicionais, status, equipes e referências de SLA. Os chamados recebem um registro do produto e do caminho selecionado, que permanece no histórico após alterações nos vínculos. Novos chamados continuam enviando a categoria mais específica em `categoryId`, acompanhada do produto e do caminho selecionado.

## Novo chamado, aparência e dashboards

O botão **Novo chamado**, no cabeçalho, abre o formulário sobre a página atual. Fechar a janela mantém o rascunho nesta aba; **Descartar rascunho** limpa o preenchimento. O rascunho é separado por usuário e organização e removido após criação confirmada ou saída da conta. O acesso direto a `/chamados/novo` continua disponível em página própria.

Administradores configuram **Configurações → Aparência**: nome exibido, logo PNG/JPEG/WebP até 2 MB, cor principal e cor do menu. A prévia permite testar os dois temas antes de salvar. A marca vale para a área autenticada da organização; o login mantém a identidade padrão. Os dados ficam em `organizations.settings.branding`, preservando as demais configurações; a logo usa o armazenamento e a inspeção já existentes. Nenhuma migration é necessária. O limite de transporte das Server Actions é de 3 MB para comportar a imagem de 2 MB e os campos do formulário.

O dashboard diferencia gestão (permissões de administração e consulta geral), técnicos (operação atribuída ou das próprias equipes) e solicitantes (chamados autorizados). A fila **Agora** independe do período; resultados usam datas de criação, primeira resposta registrada ou resolução, conforme o indicador, no fuso da organização. Tempos médios são corridos; percentuais de SLA usam medições concluídas e as regras existentes. Chamados reabertos deixam a série de resolução até nova resolução. Produtos e categorias são agrupados por identificador e exibem um dos nomes históricos registrados, sem alterar os chamados.

Testes de navegador devem utilizar a aplicação já disponível: defina `PLAYWRIGHT_EXTERNAL_SERVER=1` e execute `pnpm test:e2e tests/e2e/modern-workspace.spec.ts --workers=1`. O teste integrado `dashboard-branding.test.ts` usa `TEST_DATABASE_URL` e faz rollback de todas as fixtures; sem essa variável ele é ignorado, sem iniciar contêineres.

## Apagar cadastros

Clientes, contatos, unidades, usuários, equipes, tipos, prioridades, grupos e categorias oferecem **Apagar**, com confirmação antes da exclusão definitiva. A ação usa as permissões de gerenciamento existentes, limita a exclusão à organização atual e registra auditoria na mesma transação.

Vínculos com chamados, histórico de atividades e outros cadastros podem impedir a exclusão; nesse caso, a tela explica o motivo e a opção de desativar continua disponível. Não há exclusão automática de clientes junto com seus contatos ou unidades. As associações de perfil e equipe de um usuário são removidas conforme as regras existentes do banco. O usuário não pode apagar o próprio acesso. Ao apagar um usuário sem histórico, a identidade e suas credenciais são removidas somente se não houver acesso a outra organização.

## Comandos de qualidade

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:integration
pnpm build
pnpm db:check
```

Os testes de integração sobem MySQL 8.4.12 real com Testcontainers; não há fallback para outro banco.

## Migrations

```bash
pnpm db:generate --name=minha-alteracao
pnpm db:check
pnpm db:migrate
```

O processo obrigatório é: editar schema Drizzle, gerar SQL, revisar o SQL, executar `db:check`, versionar e aplicar `db:migrate`. Migrations customizadas cobrem FULLTEXT, triggers append-only, checks e endurecimento do MySQL. O comando de sincronização direta de schema não faz parte de nenhum fluxo de implantação.

Mais detalhes em [arquitetura](docs/ARCHITECTURE.md), [operações](docs/OPERATIONS.md) e [segurança](docs/SECURITY.md).
