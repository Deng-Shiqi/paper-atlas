export interface Reference {
  key: string;
  title: string;
  text: string;
  number: number | null;
  target?: string;
}

export interface Paper {
  id: string;
  title: string;
  authors: string[];
  arxiv: string | null;
  file: string;
  refs: Reference[];
}

export const cleanTitle = (title: string) => title.replace(/\$/g, "");
