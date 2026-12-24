// Formatos usados pelas páginas e componentes. Os serviços em
// src/server/services convertem as linhas do banco para estes formatos.

export interface Section {
  texto: string;
  img?: string;
  legenda?: string;
}

export interface News {
  id: number;
  slug: string;
  title: string;
  author?: string;
  subt?: string;
  endtxt?: string;
  link?: string;
  revista?: boolean;
  sections: Section[];
  miniatureImg: string;
}

export interface ProjectCardProps {
  new: News;
}

export interface AuthorInfo {
  [key: string]: {
    name: string;
    text: string;
    image: string;
  };
}

export interface Project {
  id: number;
  slug: string;
  title: string;
  author: string;
  description: string;
  category: string;
  categorylink: string;
  img: string;
  ano: string;
  pag: string;
  price: string;
  buy: string;
  whats: string;
}

/** Item do menu "Coleções" do site. */
export interface MenuCollection {
  slug: string;
  label: string;
}

export interface CollectionView {
  slug: string;
  title: string;
  texto: string;
}
