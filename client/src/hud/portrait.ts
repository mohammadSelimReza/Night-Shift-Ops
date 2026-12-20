/** "Mayor Odessa" → "mayor-odessa": the file name of an NPC's painted portrait. */
export const portraitId = (name: string): string =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** The letter shown on a medallion when no painted portrait exists. */
export const monogram = (name: string): string => name.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? "?";

export const portraitUrl = (id: string): string => `/assets/portraits/${id}.png`;
