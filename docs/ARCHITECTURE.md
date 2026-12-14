# Arquitetura

O Polo Desk é um monólito modular em Next.js, com serviços de domínio executados no servidor, worker separado e persistência MySQL por Drizzle ORM. A tabela `tickets` é a fonte do estado atual; `ticket_events` é uma timeline append-only, não um event store.

## Limites principais

- `src/db/schema`: tabelas agrupadas por domínio;
- `src/db/relations`: relações usadas por Drizzle e Better Auth;
- `src/server`: autorização, transações e regras de domínio;
- `src/workers`: processamento concorrente de SLA;
- `src/app`: UI e endpoints HTTP;
- `drizzle`: migrations SQL revisadas e versionadas.

Toda entidade operacional inclui `organization_id`. Serviços sempre filtram a organização ativa e relações sensíveis usam FKs compostas para impedir cruzamento de tenant no banco.

## Modelo ER

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : has
  USERS ||--o{ ACCOUNTS : authenticates
  USERS ||--o{ ORGANIZATION_MEMBERS : joins
  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : contains
  ORGANIZATION_MEMBERS ||--o{ MEMBER_ROLES : receives
  ROLES ||--o{ MEMBER_ROLES : grants
  ROLES ||--o{ ROLE_PERMISSIONS : includes
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : defines

  ORGANIZATIONS ||--o{ CLIENTS : owns
  CLIENTS ||--o{ CLIENT_UNITS : has
  CLIENTS ||--o{ CONTACTS : has
  ORGANIZATION_MEMBERS o|--o| CONTACTS : portal_identity
  ORGANIZATIONS ||--o{ TEAMS : owns
  TEAMS ||--o{ TEAM_MEMBERS : contains
  ORGANIZATION_MEMBERS ||--o{ TEAM_MEMBERS : participates

  ORGANIZATIONS ||--|| TICKET_COUNTERS : sequences
  ORGANIZATIONS ||--o{ TICKETS : owns
  CLIENTS ||--o{ TICKETS : requests
  CONTACTS ||--o{ TICKETS : opens
  TEAMS o|--o{ TICKETS : handles
  ORGANIZATION_MEMBERS o|--o{ TICKETS : assigned
  TICKET_CATEGORIES ||--o{ TICKETS : classifies
  TICKET_TYPES ||--o{ TICKETS : types
  PRIORITIES ||--o{ TICKETS : prioritizes
  TICKETS ||--o{ TICKET_COMMENTS : discusses
  TICKETS ||--o{ TICKET_EVENTS : records
  TICKETS ||--o{ TICKET_ATTACHMENTS : stores

  BUSINESS_CALENDARS ||--o{ BUSINESS_HOURS : schedules
  BUSINESS_CALENDARS ||--o{ HOLIDAYS : excludes
  SLA_POLICIES ||--o{ SLA_TARGETS : defines
  TICKETS ||--o{ SLA_INSTANCES : tracks
  SLA_INSTANCES ||--o{ SLA_PAUSES : pauses

  ORGANIZATIONS ||--o{ AUDIT_LOGS : audits
```

## Concorrência

O protocolo usa UUID como chave interna e `sequence_number` por organização para apresentação `#000001`. A criação abre uma única transação InnoDB, cria o contador se necessário, bloqueia sua linha com `SELECT ... FOR UPDATE`, incrementa, insere chamado, evento, SLAs e auditoria, e só então confirma. `UNIQUE (organization_id, sequence_number)` fornece defesa adicional.

O worker busca lotes ordenados por prazo com `FOR UPDATE SKIP LOCKED`, grava lease curto, confirma e processa cada item em transação curta. Deadlocks e lock timeouts são repetidos com backoff e jitter. Eventos e mudanças de estado são idempotentes.

## Busca

- B-tree: tenant + protocolo, status, cliente, solicitante, equipe, operador e datas;
- prefixo: protocolo, e-mail, telefone e termos curtos;
- FULLTEXT: assunto/descrição, nomes de cliente e nome do contato;
- serviço de query isolado para permitir um mecanismo externo no futuro sem alterar o domínio.
