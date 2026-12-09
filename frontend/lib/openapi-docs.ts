// Turns the OpenAPI document into plain data for the /api-docs page (spec S13,
// AC-S13-04, decision D31). Pure functions, no network: the page renders from the
// bundled lib/api/openapi.json, so it works offline.

type Json = Record<string, unknown>;

export interface SchemaRef {
  /** Human-readable type, e.g. "string (uuid)", "array of Term", "Image or null". */
  type: string;
  /** Names of component schemas this type links to. */
  refs: string[];
  enumValues?: string[];
  constraints?: string;
}

export interface ParameterDoc {
  name: string;
  in: string;
  required: boolean;
  description?: string;
  schema: SchemaRef;
  defaultValue?: string;
}

export interface ResponseDoc {
  status: string;
  description: string;
  body?: SchemaRef;
}

export interface OperationDoc {
  id: string;
  method: string;
  path: string;
  summary?: string;
  description?: string;
  auth: 'none' | 'optional' | 'required';
  parameters: ParameterDoc[];
  requestBody?: { contentType: string; schema: SchemaRef; required: boolean };
  responses: ResponseDoc[];
}

export interface TagDoc {
  name: string;
  operations: OperationDoc[];
}

export interface PropertyDoc {
  name: string;
  required: boolean;
  description?: string;
  schema: SchemaRef;
}

export interface SchemaDoc {
  name: string;
  description?: string;
  type: SchemaRef;
  properties: PropertyDoc[];
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

const refName = (ref: string): string => ref.split('/').pop() ?? ref;

/** Follows a local `$ref` (`#/components/...`) inside the document. */
export function resolve(doc: Json, value: unknown): Json {
  let node = value as Json;
  for (let i = 0; i < 10 && typeof node?.$ref === 'string'; i++) {
    const path = (node.$ref as string).replace(/^#\//, '').split('/');
    node = path.reduce<Json>((acc, key) => (acc?.[key] as Json) ?? {}, doc);
  }
  return node ?? {};
}

function constraintsOf(schema: Json): string | undefined {
  const parts: string[] = [];
  if (schema.minLength !== undefined) parts.push(`min length ${String(schema.minLength)}`);
  if (schema.maxLength !== undefined) parts.push(`max length ${String(schema.maxLength)}`);
  if (schema.minimum !== undefined) parts.push(`min ${String(schema.minimum)}`);
  if (schema.maximum !== undefined) parts.push(`max ${String(schema.maximum)}`);
  if (schema.maxItems !== undefined) parts.push(`at most ${String(schema.maxItems)} items`);
  return parts.length ? parts.join(', ') : undefined;
}

/** Describes a schema without expanding referenced component schemas. */
export function describeSchema(schema: unknown): SchemaRef {
  const s = (schema ?? {}) as Json;
  if (typeof s.$ref === 'string') {
    const name = refName(s.$ref);
    return { type: name, refs: [name] };
  }
  const variants = (s.oneOf ?? s.anyOf) as unknown[] | undefined;
  if (Array.isArray(variants)) {
    const parts = variants.map(describeSchema);
    return {
      type: parts.map((p) => p.type).join(' or '),
      refs: parts.flatMap((p) => p.refs),
    };
  }
  const types = Array.isArray(s.type) ? (s.type as string[]) : s.type ? [s.type as string] : [];
  if (types.includes('array')) {
    const items = describeSchema(s.items);
    return { type: `array of ${items.type}`, refs: items.refs, constraints: constraintsOf(s) };
  }
  if (types.length === 1 && types[0] === 'null') return { type: 'null', refs: [] };
  const base = types.filter((t) => t !== 'null').join(' or ') || 'object';
  const format = typeof s.format === 'string' ? ` (${s.format})` : '';
  const nullable = types.includes('null') ? ' or null' : '';
  return {
    type: `${base}${format}${nullable}`,
    refs: [],
    enumValues: Array.isArray(s.enum) ? (s.enum as unknown[]).map(String) : undefined,
    constraints: constraintsOf(s),
  };
}

function authOf(doc: Json, op: Json): OperationDoc['auth'] {
  const security = (op.security ?? doc.security ?? []) as Json[];
  if (security.length === 0) return 'none';
  const anonymousAllowed = security.some((req) => Object.keys(req).length === 0);
  return anonymousAllowed ? (security.length > 1 ? 'optional' : 'none') : 'required';
}

function parametersOf(doc: Json, pathItem: Json, op: Json): ParameterDoc[] {
  const raw = [
    ...((pathItem.parameters as unknown[]) ?? []),
    ...((op.parameters as unknown[]) ?? []),
  ];
  return raw.map((p) => {
    const param = resolve(doc, p);
    const schema = (param.schema ?? {}) as Json;
    const resolvedSchema = resolve(doc, schema);
    const described = describeSchema(schema);
    return {
      name: String(param.name),
      in: String(param.in),
      required: param.required === true,
      description: param.description as string | undefined,
      schema: {
        ...described,
        enumValues:
          described.enumValues ??
          (Array.isArray(resolvedSchema.enum)
            ? (resolvedSchema.enum as unknown[]).map(String)
            : undefined),
      },
      defaultValue: schema.default !== undefined ? String(schema.default) : undefined,
    };
  });
}

function bodyOf(
  doc: Json,
  content: unknown,
): { contentType: string; schema: SchemaRef } | undefined {
  const entries = Object.entries((content ?? {}) as Record<string, Json>);
  if (entries.length === 0) return undefined;
  const [contentType, media] = entries[0];
  return { contentType, schema: describeSchema(media.schema) };
}

/** Every operation, grouped by its first tag, in the document's tag order. */
export function operationsByTag(doc: Json): TagDoc[] {
  const tags = new Map<string, OperationDoc[]>(
    ((doc.tags as Json[]) ?? []).map((t) => [String(t.name), []]),
  );
  for (const [path, item] of Object.entries((doc.paths ?? {}) as Record<string, Json>)) {
    for (const method of METHODS) {
      const op = item[method] as Json | undefined;
      if (!op) continue;
      const tag = String(((op.tags as string[]) ?? ['Other'])[0]);
      const requestBody = op.requestBody ? resolve(doc, op.requestBody) : undefined;
      const body = requestBody ? bodyOf(doc, requestBody.content) : undefined;
      const operation: OperationDoc = {
        id: String(op.operationId ?? `${method}-${path}`),
        method: method.toUpperCase(),
        path,
        summary: op.summary as string | undefined,
        description: op.description as string | undefined,
        auth: authOf(doc, op),
        parameters: parametersOf(doc, item, op),
        requestBody: body && { ...body, required: requestBody?.required === true },
        responses: Object.entries((op.responses ?? {}) as Record<string, unknown>).map(
          ([status, r]) => {
            const response = resolve(doc, r);
            return {
              status,
              description: String(response.description ?? ''),
              body: bodyOf(doc, response.content)?.schema,
            };
          },
        ),
      };
      if (!tags.has(tag)) tags.set(tag, []);
      tags.get(tag)!.push(operation);
    }
  }
  return [...tags]
    .filter(([, ops]) => ops.length)
    .map(([name, operations]) => ({ name, operations }));
}

/** Every component schema with its properties. */
export function schemas(doc: Json): SchemaDoc[] {
  const all = ((doc.components as Json)?.schemas ?? {}) as Record<string, Json>;
  return Object.entries(all).map(([name, schema]) => {
    const required = new Set((schema.required as string[]) ?? []);
    const properties = Object.entries((schema.properties ?? {}) as Record<string, Json>).map(
      ([prop, s]) => ({
        name: prop,
        required: required.has(prop),
        description: s.description as string | undefined,
        schema: describeSchema(s),
      }),
    );
    return {
      name,
      description: schema.description as string | undefined,
      type: describeSchema(schema),
      properties,
    };
  });
}
