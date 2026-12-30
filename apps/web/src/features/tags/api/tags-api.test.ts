import { apiClient } from '../../../lib/api/client';
import { createTag, deleteTag, listTags, renameTag } from './tags-api';
import type { TagListResponse, TagResponse } from '../types';

jest.mock('../../../lib/api/client', () => ({
  apiClient: {
    delete: jest.fn(),
    get: jest.fn(),
    patch: jest.fn(),
    post: jest.fn(),
  },
}));

const apiClientMock = jest.mocked(apiClient);
const tag = {
  id: 'tag-1',
  name: 'Work',
  createdAt: '2026-12-15T09:00:00.000Z',
};

describe('tags API', () => {
  beforeEach(() => {
    apiClientMock.delete.mockReset();
    apiClientMock.get.mockReset();
    apiClientMock.patch.mockReset();
    apiClientMock.post.mockReset();
  });

  it('lists tags with an optional abort signal', async () => {
    const controller = new AbortController();
    const response: TagListResponse = { tags: [tag] };
    apiClientMock.get.mockResolvedValue(response);

    await expect(listTags(controller.signal)).resolves.toEqual(response);
    expect(apiClientMock.get).toHaveBeenCalledWith('/v1/tags', {
      signal: controller.signal,
    });
  });

  it('creates a tag', async () => {
    const response: TagResponse = { tag };
    apiClientMock.post.mockResolvedValue(response);

    await expect(createTag({ name: 'Work' })).resolves.toEqual(response);
    expect(apiClientMock.post).toHaveBeenCalledWith('/v1/tags', { name: 'Work' });
  });

  it('renames a tag using an encoded identifier', async () => {
    const renamed = { ...tag, name: 'Job' };
    apiClientMock.patch.mockResolvedValue({ tag: renamed });

    await expect(renameTag('tag/1', { name: 'Job' })).resolves.toEqual({ tag: renamed });
    expect(apiClientMock.patch).toHaveBeenCalledWith('/v1/tags/tag%2F1', {
      name: 'Job',
    });
  });

  it('deletes a tag using an encoded identifier', async () => {
    apiClientMock.delete.mockResolvedValue(undefined);

    await deleteTag('tag/1');

    expect(apiClientMock.delete).toHaveBeenCalledWith('/v1/tags/tag%2F1');
  });
});
