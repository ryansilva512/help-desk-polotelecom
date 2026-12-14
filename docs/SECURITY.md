# Segurança

- Não existe cadastro público. Administradores provisionam usuários e atribuem perfis/equipes.
- Senhas provisórias exigem troca no primeiro acesso; redefinições revogam sessões existentes.
- Contas e memberships desativados não criam sessão; desativação remove sessões atuais.
- RBAC é união de permissões dos perfis, sempre verificado no backend.
- Toda consulta operacional inclui `organization_id`; FKs compostas reforçam isolamento.
- Timeline e auditoria têm triggers que bloqueiam update/delete.
- Conteúdo textual é sanitizado no servidor e uma cópia normalizada atende busca/indexação.
- Uploads são limitados a 20 MB, validados por assinatura, extensão e MIME; executáveis, compactados, SVG e HTML são bloqueados.
- ClamAV é obrigatório e fail-closed em produção. Objetos usam chave não previsível e downloads recebem URL assinada de 60 segundos.
- Segredos nunca devem entrar no Git. Use senhas distintas para root, aplicação, storage e SMTP.

Antes da produção, troque todos os valores da `.env.example`, restrinja as permissões do usuário de migrations e confirme a política de retenção e exclusão de anexos.
