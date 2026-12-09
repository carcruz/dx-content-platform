import type { Metadata } from 'next';
import { ApiText } from '@/components/ApiText';
import openapi from '@/lib/api/openapi.json';
import { operationsByTag, schemas, type SchemaRef } from '@/lib/openapi-docs';

// API reference (spec S13, AC-S13-04, decision D31): rendered on the server from the
// bundled OpenAPI document, with Visual Framework styles and no external scripts, so it
// works offline and stays accessible.

export const metadata: Metadata = { title: 'API reference' };

const doc = openapi as unknown as Record<string, unknown>;
const info = doc.info as { title: string; version: string; summary?: string; description?: string };
const securitySchemes = ((doc.components as Record<string, unknown>).securitySchemes ??
  {}) as Record<
  string,
  { type: string; scheme?: string; in?: string; name?: string; description?: string }
>;

const AUTH_LABEL = {
  none: 'No sign-in needed',
  optional: 'Sign-in optional (answers depend on the caller)',
  required: 'Sign-in required',
} as const;

const anchor = (prefix: string, name: string) =>
  `${prefix}-${name.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}`;

function Type({ schema }: { schema: SchemaRef }) {
  let rest = schema.type;
  const parts: React.ReactNode[] = [];
  for (const ref of schema.refs) {
    const at = rest.indexOf(ref);
    if (at < 0) continue;
    parts.push(rest.slice(0, at));
    parts.push(
      <a key={`${ref}-${parts.length}`} href={`#${anchor('schema', ref)}`}>
        {ref}
      </a>,
    );
    rest = rest.slice(at + ref.length);
  }
  parts.push(rest);
  return (
    <>
      <code>{parts}</code>
      {schema.enumValues && (
        <>
          {' '}
          one of{' '}
          {schema.enumValues.map((v, i) => (
            <span key={v}>
              {i > 0 && ', '}
              <code>{v}</code>
            </span>
          ))}
        </>
      )}
      {schema.constraints && <> ({schema.constraints})</>}
    </>
  );
}

export default function ApiDocsPage() {
  const tags = operationsByTag(doc);
  const components = schemas(doc);

  return (
    <div className="kh-container kh-api-docs | vf-stack vf-stack--600">
      <header className="vf-stack vf-stack--400">
        <p className="kh-status__eyebrow">Version {info.version}</p>
        <h1 className="vf-text vf-text-heading--1">{info.title}</h1>
        {info.summary && <p className="vf-text-body vf-text-body--2">{info.summary}</p>}
        <p>
          Base URL: <code>/api/v1</code>. Machine-readable contract:{' '}
          <a href="/api/v1/openapi.json">openapi.json</a>.
        </p>
      </header>

      <nav aria-labelledby="api-contents" className="kh-api-docs__toc">
        <h2 id="api-contents" className="vf-text vf-text-heading--4">
          Contents
        </h2>
        <ul>
          <li>
            <a href="#overview">Overview and authentication</a>
          </li>
          {tags.map((tag) => (
            <li key={tag.name}>
              <a href={`#${anchor('tag', tag.name)}`}>{tag.name}</a>
              <ul>
                {tag.operations.map((op) => (
                  <li key={op.id}>
                    <a href={`#${anchor('op', op.id)}`}>
                      <code>{op.method}</code> {op.path}
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
          <li>
            <a href="#schemas">Schemas</a>
          </li>
        </ul>
      </nav>

      <section aria-labelledby="overview" className="vf-stack vf-stack--400">
        <h2 id="overview" className="vf-text vf-text-heading--2">
          Overview and authentication
        </h2>
        <ApiText text={info.description} />
        <dl className="kh-api-docs__auth">
          {Object.entries(securitySchemes).map(([name, s]) => (
            <div key={name}>
              <dt>
                <code>{name}</code>:{' '}
                {s.type === 'http' ? `HTTP ${s.scheme}` : `${s.in} ${s.name ?? ''}`}
              </dt>
              <dd>
                <ApiText text={s.description} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {tags.map((tag) => (
        <section
          key={tag.name}
          aria-labelledby={anchor('tag', tag.name)}
          className="vf-stack vf-stack--400"
        >
          <h2 id={anchor('tag', tag.name)} className="vf-text vf-text-heading--2">
            {tag.name}
          </h2>
          {tag.operations.map((op) => (
            <article
              key={op.id}
              aria-labelledby={anchor('op', op.id)}
              className="kh-api-docs__op | vf-stack vf-stack--200"
            >
              <h3 id={anchor('op', op.id)} className="vf-text vf-text-heading--3">
                <span className={`kh-method kh-method--${op.method.toLowerCase()}`}>
                  {op.method}
                </span>{' '}
                <code>{op.path}</code>
              </h3>
              {op.summary && <p className="kh-api-docs__summary">{op.summary}</p>}
              <p className="kh-api-docs__auth-note">{AUTH_LABEL[op.auth]}</p>
              <ApiText text={op.description} />

              {op.parameters.length > 0 && (
                <div className="kh-table-wrap">
                  <table className="kh-table">
                    <caption>Parameters</caption>
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col">In</th>
                        <th scope="col">Type</th>
                        <th scope="col">Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      {op.parameters.map((p) => (
                        <tr key={`${p.in}-${p.name}`}>
                          <td>
                            <code>{p.name}</code>
                            {p.required && ' (required)'}
                          </td>
                          <td>{p.in}</td>
                          <td>
                            <Type schema={p.schema} />
                            {p.defaultValue && (
                              <>
                                , default <code>{p.defaultValue}</code>
                              </>
                            )}
                          </td>
                          <td>
                            <ApiText text={p.description} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {op.requestBody && (
                <p>
                  Request body{op.requestBody.required ? ' (required)' : ''}:{' '}
                  <code>{op.requestBody.contentType}</code>, <Type schema={op.requestBody.schema} />
                </p>
              )}

              <div className="kh-table-wrap">
                <table className="kh-table">
                  <caption>Responses</caption>
                  <thead>
                    <tr>
                      <th scope="col">Status</th>
                      <th scope="col">Meaning</th>
                      <th scope="col">Body</th>
                    </tr>
                  </thead>
                  <tbody>
                    {op.responses.map((r) => (
                      <tr key={r.status}>
                        <td>
                          <code>{r.status}</code>
                        </td>
                        <td>
                          <ApiText text={r.description} />
                        </td>
                        <td>{r.body ? <Type schema={r.body} /> : 'none'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))}
        </section>
      ))}

      <section aria-labelledby="schemas" className="vf-stack vf-stack--400">
        <h2 id="schemas" className="vf-text vf-text-heading--2">
          Schemas
        </h2>
        {components.map((s) => (
          <article
            key={s.name}
            aria-labelledby={anchor('schema', s.name)}
            className="kh-api-docs__op | vf-stack vf-stack--200"
          >
            <h3 id={anchor('schema', s.name)} className="vf-text vf-text-heading--3">
              <code>{s.name}</code>
            </h3>
            <ApiText text={s.description} />
            {s.properties.length > 0 ? (
              <div className="kh-table-wrap">
                <table className="kh-table">
                  <caption>Properties of {s.name}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Property</th>
                      <th scope="col">Type</th>
                      <th scope="col">Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.properties.map((p) => (
                      <tr key={p.name}>
                        <td>
                          <code>{p.name}</code>
                          {p.required && ' (required)'}
                        </td>
                        <td>
                          <Type schema={p.schema} />
                        </td>
                        <td>
                          <ApiText text={p.description} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>
                <Type schema={s.type} />
              </p>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
