import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import { parse } from 'yaml';
import { repoRoot } from './env.js';

// Validates live API responses against docs/openapi.yaml (testing-strategy.md, layer 4).

interface MediaType {
  schema?: unknown;
}
interface ResponseObject {
  $ref?: string;
  content?: Record<string, MediaType>;
}
interface Operation {
  operationId?: string;
  responses: Record<string, ResponseObject>;
}
export interface OpenApiDoc {
  paths: Record<string, Record<string, Operation | unknown>>;
  components: { responses: Record<string, ResponseObject>; schemas: Record<string, unknown> };
}

export const openapi = parse(
  readFileSync(path.join(repoRoot, 'docs/openapi.yaml'), 'utf8'),
) as OpenApiDoc;

const DOC_ID = 'https://knowledge-hub.local/openapi.json';
// ajv-formats is CommonJS; its default export sits under `.default` in ESM.
const addFormats = addFormatsModule.default;
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: DOC_ID, components: openapi.components });

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/** Every operation in the document, keyed by operationId. */
export const operations = new Map<string, Operation>(
  Object.values(openapi.paths).flatMap((item) =>
    Object.entries(item)
      .filter(([method]) => HTTP_METHODS.includes(method))
      .map(([, op]) => [(op as Operation).operationId ?? '', op as Operation]),
  ),
);

const resolveResponse = (res: ResponseObject): ResponseObject => {
  if (!res.$ref) return res;
  const name = res.$ref.replace('#/components/responses/', '');
  const target = openapi.components.responses[name];
  if (!target) throw new Error(`Unresolved response ref ${res.$ref}`);
  return target;
};

const rewriteRefs = (node: unknown): unknown => {
  if (Array.isArray(node)) return node.map(rewriteRefs);
  if (node && typeof node === 'object') {
    return Object.fromEntries(
      Object.entries(node).map(([k, v]) =>
        k === '$ref' && typeof v === 'string' && v.startsWith('#/')
          ? [k, DOC_ID + v]
          : [k, rewriteRefs(v)],
      ),
    );
  }
  return node;
};

const cache = new Map<string, ValidateFunction>();

/** Compiled JSON-schema validator for one documented response. */
export function responseValidator(operationId: string, status: number): ValidateFunction {
  const key = `${operationId}:${status}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const op = operations.get(operationId);
  if (!op) throw new Error(`Unknown operationId ${operationId}`);
  const declared = op.responses[String(status)];
  if (!declared) throw new Error(`${operationId} does not document status ${status}`);
  const schema = resolveResponse(declared).content?.['application/json']?.schema;
  if (!schema) throw new Error(`${operationId} ${status} has no application/json schema`);
  const validate = ajv.compile(rewriteRefs(schema) as object);
  cache.set(key, validate);
  return validate;
}

/** Throws with readable details unless `body` matches the documented response. */
export function assertMatchesContract(operationId: string, status: number, body: unknown): void {
  const validate = responseValidator(operationId, status);
  if (!validate(body)) {
    throw new Error(
      `${operationId} ${status} does not match docs/openapi.yaml:\n` +
        ajv.errorsText(validate.errors, { separator: '\n' }),
    );
  }
}
