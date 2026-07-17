export interface TableRef { tableId: number; row: number; }

export function decodeRef(bits: string): TableRef | null {
  if (!/^[01]{32}$/.test(bits)) return null;
  if (bits === "0".repeat(32)) return null;
  return { tableId: parseInt(bits.slice(0, 15), 2), row: parseInt(bits.slice(15), 2) };
}
