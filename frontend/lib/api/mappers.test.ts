// @vitest-environment node
import { describe, expect, it } from 'vitest';
import collection from './__fixtures__/node-collection.json';
import detail from './__fixtures__/node-detail.json';
import type { JsonApiDocument, KnowledgeNode, Resource } from './jsonapi';
import { indexIncluded, mapDetail, mapSummary } from './mappers';

const opts = { cmsPublicUrl: 'http://localhost:8080' };
const list = collection as unknown as JsonApiDocument<KnowledgeNode[]>;
const one = detail as unknown as JsonApiDocument<KnowledgeNode>;

describe('mapSummary', () => {
  const index = indexIncluded(list.included);
  const [withImage, restricted] = list.data.map((n) => mapSummary(n, index, opts));

  it('maps every KnowledgeSummary field from Drupal machine names', () => {
    expect(withImage).toEqual({
      id: '8e5b3011-42a1-53e5-9859-af64d1335ba7',
      title: 'Service usage report: third quarter',
      summary: 'Usage figures for the third quarter, by service and region.',
      category: { id: '043e51d4-9c66-5ef4-85dc-b8b380086692', name: 'Reports' },
      contentOwner: 'Service Analytics',
      publishedAt: '2026-07-31',
      updatedAt: '2026-12-09T09:12:03.000Z',
      accessLevel: 'public',
      status: 'published',
      featuredImage: {
        url: 'http://localhost:8080/sites/default/files/knowledge/images/reports-1.png',
        alt: 'Bar chart of service usage by quarter',
        width: 1200,
        height: 630,
      },
    });
  });

  it('maps a missing image to null and keeps the restricted access level', () => {
    expect(restricted?.featuredImage).toBeNull();
    expect(restricted?.accessLevel).toBe('restricted');
    expect(restricted?.category).toEqual({
      id: '7dff68a0-5ec2-5983-8117-48e56dc8ed98',
      name: 'News',
    });
  });

  it('never leaks Drupal internals (nid, vid, links, relationships)', () => {
    expect(Object.keys(withImage!).sort()).toEqual(
      [
        'accessLevel',
        'category',
        'contentOwner',
        'featuredImage',
        'id',
        'publishedAt',
        'status',
        'summary',
        'title',
        'updatedAt',
      ].sort(),
    );
  });

  it('derives status from moderation_state, falling back to the published flag', () => {
    const node = structuredClone(list.data[0]!);
    node.attributes.moderation_state = 'draft';
    expect(mapSummary(node, index, opts).status).toBe('draft');
    node.attributes.moderation_state = undefined;
    node.attributes.status = false;
    expect(mapSummary(node, index, opts).status).toBe('draft');
  });

  it('treats an unknown access level as restricted (fails closed)', () => {
    const node = structuredClone(list.data[0]!);
    node.attributes.field_access_level = 'something-new';
    expect(mapSummary(node, index, opts).accessLevel).toBe('restricted');
  });

  it('rejects a node without a category as an internal error', () => {
    const node = structuredClone(list.data[0]!);
    node.relationships!.field_category = { data: null };
    expect(() => mapSummary(node, index, opts)).toThrow(/category/);
  });
});

describe('mapDetail', () => {
  const item = mapDetail(one.data, indexIncluded(one.included), opts);

  it('adds tags, the supporting document as a BFF URL, and the body', () => {
    expect(item.tags).toEqual([
      { id: 'c3a9e4f2-8d1b-4c6a-b5e7-0a2f1d3c4b01', name: 'human data' },
      { id: 'c3a9e4f2-8d1b-4c6a-b5e7-0a2f1d3c4b02', name: 'compliance' },
    ]);
    expect(item.supportingDocument).toEqual({
      url: '/api/v1/files/6d1e9a40-2c3b-4b8f-a0de-7f3c2b1a9e55',
      filename: 'guidance-3.pdf',
      sizeBytes: 18342,
    });
    expect(item.category.name).toBe('Guidance');
    expect(item.body).toContain('<p>Read this first.</p>');
  });

  it('[AC-S07-12] strips scripts, event handlers and javascript: URLs from the body', () => {
    expect(item.body).not.toMatch(/<script|alert\('xss'\)|onclick|onerror|javascript:|<iframe/i);
  });

  it('does not advertise a document the caller cannot see (not included)', () => {
    const included = (one.included ?? []).filter((r: Resource) => r.type !== 'file--file');
    expect(mapDetail(one.data, indexIncluded(included), opts).supportingDocument).toBeNull();
  });
});
