import { useCallback, useEffect, useState } from 'react';
import {
  createTag,
  deleteTag,
  listTags,
  renameTag,
} from '../api/tags-api';
import type { CreateTagInput, RenameTagInput, TagDto } from '../types';
import { getTagErrorMessage } from '../utils/tag-errors';

export type TagsLoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; tags: TagDto[] };

export interface UseTagsResult {
  state: TagsLoadState;
  reload: () => void;
  create: (input: CreateTagInput) => Promise<TagDto>;
  rename: (tagId: string, input: RenameTagInput) => Promise<TagDto>;
  remove: (tagId: string) => Promise<void>;
}

function sortTags(tags: TagDto[]): TagDto[] {
  return [...tags].sort((left, right) => left.name.localeCompare(right.name));
}

export function useTags(): UseTagsResult {
  const [state, setState] = useState<TagsLoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });

    void listTags(controller.signal)
      .then(({ tags }) => {
        if (!controller.signal.aborted) {
          setState({ status: 'ready', tags: sortTags(tags) });
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setState({
          status: 'error',
          message: getTagErrorMessage(error, 'Unable to load your tags. Please try again.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  const create = useCallback(async (input: CreateTagInput): Promise<TagDto> => {
    const { tag } = await createTag(input);

    setState((current) =>
      current.status === 'ready'
        ? { status: 'ready', tags: sortTags([...current.tags, tag]) }
        : current,
    );

    return tag;
  }, []);

  const rename = useCallback(
    async (tagId: string, input: RenameTagInput): Promise<TagDto> => {
      const { tag } = await renameTag(tagId, input);

      setState((current) =>
        current.status === 'ready'
          ? {
              status: 'ready',
              tags: sortTags(
                current.tags.map((existing) => (existing.id === tag.id ? tag : existing)),
              ),
            }
          : current,
      );

      return tag;
    },
    [],
  );

  const remove = useCallback(async (tagId: string): Promise<void> => {
    await deleteTag(tagId);

    setState((current) =>
      current.status === 'ready'
        ? {
            status: 'ready',
            tags: current.tags.filter((existing) => existing.id !== tagId),
          }
        : current,
    );
  }, []);

  return { state, reload, create, rename, remove };
}
