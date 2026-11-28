import type { Report } from "../types";

export const dataBase = `${import.meta.env.BASE_URL}data/`;

export function assetUrl(report: Report, file: string): string | null {
  return report.assets ? dataBase + report.assets + "/" + encodeURIComponent(file) : null;
}

export async function readData<T>(file: string): Promise<T> {
  const response = await fetch(dataBase + file);
  if (!response.ok) throw new Error("无法载入阅读资料（" + response.status + "）");
  return response.json();
}
