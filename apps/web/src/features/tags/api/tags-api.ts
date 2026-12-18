import { apiClient } from '../../../lib/api/client';
import type {
  CreateTagInput,
  RenameTagInput,
  TagListResponse,
  TagResponse,
} from '../types';

export function listTags(signal?: AbortSignal): Promise<TagListResponse> {
  return apiClient.get<TagListResponse>('/v1/tags', { signal });
}

export function createTag(input: CreateTagInput): Promise<TagResponse> {
  return apiClient.post<TagResponse>('/v1/tags', input);
}

export function renameTag(tagId: string, input: RenameTagInput): Promise<TagResponse> {
  return apiClient.patch<TagResponse>(`/v1/tags/${encodeURIComponent(tagId)}`, input);
}

export function deleteTag(tagId: string): Promise<void> {
  return apiClient.delete<void>(`/v1/tags/${encodeURIComponent(tagId)}`);
}
