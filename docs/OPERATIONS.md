# Operações

## Produção

Copie `.env.example` para um arquivo de segredos fora do repositório, substitua todos os valores e execute:

```bash
docker compose --env-file /caminho/seguro/polo-desk.env -f compose.prod.yml up --build -d
```

O banco só participa da rede interna. Caddy termina HTTPS e publica apenas portas 80/443. O serviço `migrate` executa migrations antes de aplicação e worker iniciarem. Nunca rode duas instâncias do migrator ao mesmo tempo.

Forneça `DATABASE_URL` e `MIGRATION_DATABASE_URL` completas, com caracteres reservados da senha codificados para URL. O usuário de aplicação deve possuir somente permissões de leitura/escrita nas tabelas; o usuário de migration precisa das permissões DDL necessárias no schema, sem privilégios globais. As credenciais `MINIO_ROOT_*` são exclusivas do bootstrap, enquanto `S3_ACCESS_KEY`/`S3_SECRET_KEY` identificam o usuário restrito usado pela aplicação.

## Backup

```bash
set -a
. /caminho/seguro/polo-desk.env
set +a
BACKUP_DIR=/var/backups/polo-desk scripts/backup-mysql.sh
```

Use uma conta `BACKUP_MYSQL_USER` dedicada com privilégios mínimos de leitura e execução necessários ao dump. O dump usa transação consistente do InnoDB, inclui triggers, routines e events, é compactado e criado com permissão restrita. Configure uma rotina para copiar o arquivo cifrado para storage externo; backup no mesmo disco da VPS não é suficiente.

Valide periodicamente em ambiente isolado, com a mesma imagem MySQL 8.4.12:

```bash
scripts/test-restore.sh /var/backups/polo-desk/polo_desk-AAAA.sql.gz
docker compose -f compose.restore.yml down -v
```

Um backup só é considerado válido depois de um restore testado. Documente tempo, tamanho, contagem de tabelas e responsável por cada exercício.

## Health e logs

- `GET /api/health` testa a aplicação e a conexão com o banco;
- Caddy, aplicação e worker escrevem logs estruturados em stdout;
- configure retenção do runtime Docker e envio para uma solução externa;
- monitore reinícios, latência, erros 5xx, espaço em disco, conexões e SLAs violados.

## Atualizações do banco

O digest da imagem é deliberadamente fixo. Para atualizar, valide a nova tag oficial, altere tag e digest nos três arquivos Compose, execute as suítes unitária e de integração, teste backup/restore e só depois programe a implantação.
