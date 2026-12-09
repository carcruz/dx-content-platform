# Architecture

Decisions behind every box are in [decisions.md](decisions.md); the contract is
[openapi.yaml](openapi.yaml).

## Context

```mermaid
flowchart LR
  visitor([Visitor / reader / editor<br/>browser]) -->|HTML, session cookie| fe
  channel([Other channels<br/>apps, other sites]) -->|/api/v1 + bearer token| fe
  admin([CMS administrator]) -->|/user/login, admin UI| cms
  subgraph platform [Knowledge Hub platform]
    fe[Next.js<br/>frontend + /api/v1 BFF]
    cms[Drupal 11<br/>headless CMS]
  end
  channel -.->|own OAuth client: /oauth/token| cms
  fe -->|JSON:API + user's OAuth token| cms
```

## Containers (docker compose)

```mermaid
flowchart TB
  subgraph host [Host ports]
    p3000[":3000 frontend"]
    p8080[":8080 CMS admin"]
    p3001[":3001 Grafana"]
    p9090[":9090 Prometheus"]
  end
  subgraph net [internal network: platform]
    frontend[frontend<br/>Next.js standalone, node, non-root]
    cms[cms<br/>Drupal 11 on php:apache, www-data]
    db[(db<br/>MariaDB 11.4)]
    prometheus[prometheus]
    grafana[grafana]
    blackbox[blackbox-exporter]
    cadvisor[cadvisor]
    mysqld[mysqld-exporter]
  end
  p3000 --> frontend
  p8080 --> cms
  p3001 --> grafana
  p9090 --> prometheus
  frontend -->|JSON:API, OAuth| cms
  cms --> db
  prometheus -->|/api/metrics| frontend
  prometheus --> blackbox
  blackbox -->|probes: health, /api/v1, access guard| frontend
  blackbox -->|/health| cms
  prometheus --> cadvisor
  prometheus --> mysqld --> db
  grafana --> prometheus
```

Volumes: `db-data`, `cms-files-public`, `cms-files-private` (supporting PDFs), `cms-keys`
(OAuth keys, generated on first start), `prometheus-data`, `grafana-data`.

## Where access is decided

```mermaid
flowchart LR
  req[Request to /api/v1] --> bff[BFF: validate input,<br/>resolve session or bearer]
  bff -->|user's own token| jsonapi[Drupal JSON:API]
  jsonapi --> grants{knowledge_access<br/>node grants}
  grants -->|public + published| all[everyone]
  grants -->|restricted + published| readers[readers, editors]
  grants -->|draft| editors[editors only]
```

The BFF never decides access: it forwards the caller's own token and maps Drupal's
answer to the API's status codes (restricted to anonymous: 401, draft to non-editor: 404).
The access-matrix suite proves the same rules hold when Drupal is called directly,
without the BFF.

## Authenticated write (editor saves content)

```mermaid
sequenceDiagram
  participant B as Browser
  participant F as Next.js BFF
  participant D as Drupal
  B->>F: POST /api/v1/auth/login (username, password)
  F->>D: /oauth/token (password grant, frontend-bff client)
  D-->>F: access + refresh token
  F-->>B: 200 {name, roles} + encrypted HttpOnly kh_session cookie
  B->>F: POST /api/v1/uploads/images (cookie, Origin)
  F->>F: Origin check, type by magic bytes, size limit
  F->>D: JSON:API file upload with the editor's token
  D-->>F: file id
  B->>F: POST /api/v1/knowledge (cookie, Origin, JSON)
  F->>F: zod validation (same schema as the form), sanitise body
  F->>D: JSON:API create with the editor's token
  D->>D: entity + field access, node grants, moderation
  D-->>F: 201 / 403 / 422
  F-->>B: 201 + Location, or the error shape with field details
```
