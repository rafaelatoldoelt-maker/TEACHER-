export type Product = {
  code: string;
  name: string;
  category: "paes" | "salgados";
};

export const products: Product[] = [
  { code: "choco", name: "Pão de Chocolate", category: "paes" },
  { code: "canela", name: "Canela", category: "paes" },
  { code: "ninho", name: "Ninho", category: "paes" },
  { code: "alho", name: "Alho", category: "paes" },
  { code: "cebola", name: "Cebola", category: "paes" },
  { code: "oregano", name: "Orégano", category: "paes" },
  { code: "paprica", name: "Páprica", category: "paes" },

  { code: "sal_carne", name: "Carne", category: "salgados" },
  { code: "sal_queijo", name: "Queijo", category: "salgados" },
  { code: "sal_presqueijo", name: "Presunto e Queijo", category: "salgados" },
  { code: "sal_calabresa", name: "Calabresa", category: "salgados" },
  { code: "sal_frango", name: "Frango", category: "salgados" },
];
