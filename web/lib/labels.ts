import type { Channel, Niche, ProductTypeFilter } from "./types";

export const NICHE_LABELS: Record<Niche, string> = {
  cosmeticos: "Cosméticos",
  "cuidados-pessoais": "Cuidados pessoais",
  suplementos: "Suplementos",
  fitness: "Fitness & treino",
  cursos: "Cursos digitais",
  educacao: "Ciência & educação",
  produtividade: "Produtividade",
  softwares: "Softwares & SaaS",
  tech: "Tech & IA",
  moda: "Moda",
  acessorios: "Acessórios",
  entretenimento: "Entretenimento & cultura",
};

export const CHANNEL_LABELS: Record<Channel, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  blog: "Blog / SEO",
  comunidades: "Comunidades",
  "trafego-pago": "Tráfego pago",
};

export const PRODUCT_TYPE_LABELS: Record<ProductTypeFilter, string> = {
  all: "Todos os produtos",
  fisico: "Produtos físicos",
  digital: "Produtos digitais",
};
