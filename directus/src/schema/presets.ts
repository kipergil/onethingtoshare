/**
 * Small field presets. definitions.ts declares every field through these, so each
 * field of a kind is configured the same way.
 */
export interface FieldDef {
  field: string;
  type: string;
  meta: Record<string, unknown>;
  /** Columns we compare for drift. data_type is deliberately not compared: changing it can lose data. */
  schema: Record<string, unknown> | null;
}

export interface RelationDef {
  collection: string;
  field: string;
  related_collection: string;
  schema: { on_delete: "SET NULL" | "CASCADE" | "NO ACTION" };
  meta: Record<string, unknown>;
}

export interface CollectionDef {
  collection: string;
  meta: Record<string, unknown>;
  /** null declares a folder (no table). */
  schema: Record<string, unknown> | null;
  fields: FieldDef[];
  relations?: RelationDef[];
}

interface Common {
  required?: boolean;
  note?: string;
  width?: "half" | "full";
  readonly?: boolean;
  hidden?: boolean;
}

const meta = (o: Common & { interface: string; options?: Record<string, unknown>; display?: string; special?: string[] }) => ({
  interface: o.interface,
  ...(o.options ? { options: o.options } : {}),
  ...(o.display ? { display: o.display } : {}),
  ...(o.special ? { special: o.special } : {}),
  required: o.required ?? false,
  readonly: o.readonly ?? false,
  hidden: o.hidden ?? false,
  width: o.width ?? "full",
  note: o.note ?? null,
});

export const uuidPk = (): FieldDef => ({
  field: "id",
  type: "uuid",
  meta: { ...meta({ interface: "input", readonly: true, hidden: true, special: ["uuid"] }) },
  schema: { is_primary_key: true, is_nullable: false },
});

export const textField = (field: string, o: Common & { maxLength?: number; unique?: boolean; placeholder?: string } = {}): FieldDef => ({
  field,
  type: "string",
  meta: meta({ ...o, interface: "input", ...(o.placeholder ? { options: { placeholder: o.placeholder } } : {}) }),
  schema: { max_length: o.maxLength ?? 255, is_nullable: !o.required, is_unique: o.unique ?? false },
});

export const longTextField = (field: string, o: Common = {}): FieldDef => ({
  field,
  type: "text",
  meta: meta({ ...o, interface: "input-multiline" }),
  schema: { is_nullable: !o.required },
});

export const integerField = (field: string, o: Common & { min?: number; max?: number; default?: number } = {}): FieldDef => ({
  field,
  type: "integer",
  meta: meta({ ...o, interface: "input", options: { ...(o.min !== undefined ? { min: o.min } : {}), ...(o.max !== undefined ? { max: o.max } : {}) } }),
  schema: { is_nullable: !o.required, ...(o.default !== undefined ? { default_value: o.default } : {}) },
});

export const booleanField = (field: string, o: Common & { default?: boolean } = {}): FieldDef => ({
  field,
  type: "boolean",
  meta: meta({ ...o, interface: "boolean", special: ["cast-boolean"], display: "boolean" }),
  schema: { is_nullable: false, default_value: o.default ?? false },
});

/** A JSON column, e.g. an ordered list of file ids. */
export const jsonField = (field: string, o: Common = {}): FieldDef => ({
  field,
  type: "json",
  meta: meta({ ...o, interface: "input-code", options: { language: "JSON" }, special: ["cast-json"] }),
  schema: { is_nullable: !o.required },
});

/**
 * A list of tags stored as comma-separated text (Directus "csv"), so it can be filtered
 * with _contains — a json field can't be. `presets` are offered in the panel.
 */
export const tagsField = (field: string, presets: readonly string[], o: Common = {}): FieldDef => ({
  field,
  type: "csv",
  meta: meta({ ...o, interface: "tags", options: { presets: [...presets], allowCustom: false }, special: ["cast-csv"] }),
  schema: { is_nullable: !o.required },
});

/** A dropdown whose choices are generated from a shared enum. */
export const selectField = <T extends string>(
  field: string,
  values: readonly T[],
  o: Common & { labels?: Record<T, string>; default?: T } = {},
): FieldDef => ({
  field,
  type: "string",
  meta: meta({
    ...o,
    interface: "select-dropdown",
    display: "labels",
    options: { choices: values.map((v) => ({ text: o.labels?.[v] ?? v, value: v })) },
  }),
  schema: { max_length: 32, is_nullable: !o.required && o.default === undefined, default_value: o.default ?? null },
});

export const m2o = (field: string, related: string, o: Common & { onDelete?: RelationDef["schema"]["on_delete"]; template?: string } = {}) => {
  const def: FieldDef = {
    field,
    type: "uuid",
    meta: meta({ ...o, interface: "select-dropdown-m2o", special: ["m2o"], ...(o.template ? { options: { template: o.template } } : {}) }),
    schema: { is_nullable: !o.required },
  };
  return { def, relation: (collection: string): RelationDef => ({ collection, field, related_collection: related, schema: { on_delete: o.onDelete ?? "SET NULL" }, meta: { sort_field: null } }) };
};

export const dateCreatedField = (): FieldDef => ({
  field: "date_created",
  type: "timestamp",
  meta: meta({ interface: "datetime", readonly: true, hidden: true, width: "half", special: ["date-created"], display: "datetime" }),
  schema: { is_nullable: true },
});

/** A plain timestamp the app sets itself (e.g. when a change was reviewed). */
export const dateTimeField = (field: string, o: Common = {}): FieldDef => ({
  field,
  type: "timestamp",
  meta: meta({ ...o, interface: "datetime", display: "datetime" }),
  schema: { is_nullable: true },
});

export const dateUpdatedField = (): FieldDef => ({
  field: "date_updated",
  type: "timestamp",
  meta: meta({ interface: "datetime", readonly: true, hidden: true, width: "half", special: ["date-updated"], display: "datetime" }),
  schema: { is_nullable: true },
});
