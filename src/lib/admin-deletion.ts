import { PERMISSIONS } from "@/lib/permissions";

export const DELETION_KINDS = ["client", "contact", "unit", "user", "team", "type", "priority", "category", "category_group"] as const;
export type DeletionKind = (typeof DELETION_KINDS)[number];

export const DELETION_RULES = {
  category_group: { label: "produto", permission: PERMISSIONS.CATALOG_MANAGE, blocked: "Este produto ainda possui categorias vinculadas. Desmarque os vínculos em Gerenciar classificação antes de apagá-lo, ou deixe o produto inativo." },
  client: { label: "cliente", permission: PERMISSIONS.CLIENTS_MANAGE, blocked: "Este cliente possui contatos, unidades ou chamados vinculados. Remova os cadastros dependentes que não têm histórico ou desative o cliente." },
  contact: { label: "contato", permission: PERMISSIONS.CLIENTS_MANAGE, blocked: "Este contato está vinculado a chamados e precisa permanecer no histórico. Use Desativar contato." },
  unit: { label: "unidade", permission: PERMISSIONS.CLIENTS_MANAGE, blocked: "Esta unidade possui contatos ou chamados vinculados. Remova os contatos sem histórico antes de apagar a unidade." },
  user: { label: "usuário", permission: PERMISSIONS.USERS_MANAGE, blocked: "Este usuário possui histórico de atividades ou vínculos com outros cadastros. Para preservar esses registros, use Desativar acesso." },
  team: { label: "equipe", permission: PERMISSIONS.TEAMS_MANAGE, blocked: "Esta equipe está vinculada a chamados ou é a equipe padrão de uma categoria. Altere os vínculos de configuração ou desative a equipe." },
  type: { label: "tipo de chamado", permission: PERMISSIONS.CATALOG_MANAGE, blocked: "Este tipo está em uso em chamados, categorias ou regras de SLA. Altere os vínculos de configuração ou desative o tipo." },
  priority: { label: "prioridade", permission: PERMISSIONS.CATALOG_MANAGE, blocked: "Esta prioridade está em uso em chamados, categorias ou regras de SLA. Altere os vínculos de configuração ou desative a prioridade." },
  category: { label: "categoria", permission: PERMISSIONS.CATALOG_MANAGE, blocked: "Este cadastro possui produtos, categorias, chamados ou regras de SLA vinculados. Altere os vínculos de configuração ou deixe o cadastro inativo." },
} satisfies Record<DeletionKind, { label: string; permission: string; blocked: string }>;
