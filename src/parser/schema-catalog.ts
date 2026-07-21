import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";

// The CFB27 schema (every table's fields + every enum's members) ships gzipped
// inside madden-franchise at data/schemas/27/C27_<major>_<minor>.gz. It is the
// SAME schema the decoder uses, so validating the engine's field/enum
// assumptions against it catches drift (a renamed field, a changed enum) without
// needing a save file. Format: { schemas: [ { name, attributes: [ { name, type,
// enum?: { _members: [ { _name, _value, ... } ] } } ] } ] }.

interface SchemaAttribute {
  name: string;
  type?: string;
  enum?: { _members?: Array<{ _name: string }> };
}
interface TableSchema {
  name: string;
  attributes?: SchemaAttribute[];
}

export interface SchemaCatalog {
  /** True if `field` is declared on `table`. */
  hasField(table: string, field: string): boolean;
  /** The enum member names for `table.field`, or null if the field isn't an enum
   *  (or the table/field is absent). */
  enumMembers(table: string, field: string): string[] | null;
}

/** Locate the bundled college schema file (C27_*.gz) inside madden-franchise. */
function bundledSchemaPath(): string {
  const require = createRequire(import.meta.url);
  const pkgRoot = path.dirname(require.resolve("madden-franchise/package.json"));
  const dir = path.join(pkgRoot, "data", "schemas", "27");
  const file = fs.readdirSync(dir).find((n) => /^C27_.*\.gz$/.test(n));
  if (!file) throw new Error(`No CFB27 schema (C27_*.gz) found in ${dir}`);
  return path.join(dir, file);
}

let cached: SchemaCatalog | undefined;

/** Load and index the CFB27 schema bundled in node_modules (cached per process). */
export function loadBundledSchema(): SchemaCatalog {
  if (cached) return cached;

  const raw = zlib.gunzipSync(fs.readFileSync(bundledSchemaPath())).toString("utf8");
  const parsed = JSON.parse(raw) as { schemas?: TableSchema[] };

  const tables = new Map<string, Map<string, SchemaAttribute>>();
  for (const t of parsed.schemas ?? []) {
    const attrs = new Map<string, SchemaAttribute>();
    for (const a of t.attributes ?? []) attrs.set(a.name, a);
    tables.set(t.name, attrs);
  }

  cached = {
    hasField: (table, field) => tables.get(table)?.has(field) ?? false,
    enumMembers: (table, field) => {
      const members = tables.get(table)?.get(field)?.enum?._members;
      return members ? members.map((m) => m._name) : null;
    },
  };
  return cached;
}
