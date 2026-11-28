const key = (paperId: string) => "atlas:last-page:" + paperId;

export function lastPage(paperId: string): number | null {
  try {
    const page = Number(localStorage.getItem(key(paperId)));
    return Number.isSafeInteger(page) && page > 0 ? page : null;
  } catch {
    return null;
  }
}

export function rememberPage(paperId: string, page: number) {
  try {
    localStorage.setItem(key(paperId), String(page));
  } catch {
    // Reading still works when the browser disables storage.
  }
}
