import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '../../api/client';
import { useTopic } from '../../api/realtime';
import type { components } from '../../api/schema';
import { frontPageKey } from '../une/api';

export type Brief = components['schemas']['BriefOut'];
export type BriefIn = components['schemas']['BriefIn'];
export type BriefPatch = components['schemas']['BriefPatch'];
export type BriefLayout = Brief['layout'];

/** Image above the text, beside it, or behind the title: the order of the form's choice. */
export const LAYOUTS: BriefLayout[] = ['top', 'side', 'cover'];

export const briefKey = (orgId: string, briefId: string) => ['brief', orgId, briefId] as const;
export const briefListKey = (orgId: string) => ['briefs', orgId] as const;

/** The newsroom's briefs, the newest first, by pages of `limit` (the server's page size
 *  without it); `enabled: false` waits. */
export function useBriefList(
  orgId: string,
  { enabled = true, limit }: { enabled?: boolean; limit?: number } = {},
) {
  const client = useQueryClient();
  // A brief written, edited or deleted anywhere in the newsroom refreshes the list.
  useTopic(`org:${orgId}`, (event) => {
    if (event.event.startsWith('brief.')) {
      void client.invalidateQueries({ queryKey: briefListKey(orgId) });
    }
  });
  return useInfiniteQuery({
    queryKey: [...briefListKey(orgId), limit ?? null],
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/orgs/{org_id}/briefs', {
          params: {
            path: { org_id: orgId },
            query: { ...(limit ? { limit } : {}), ...(pageParam ? { cursor: pageParam } : {}) },
          },
        }),
      ),
    getNextPageParam: (page) => page.next_cursor,
  });
}

export function useBrief(orgId: string, briefId: string) {
  const client = useQueryClient();
  useTopic(`org:${orgId}`, (event) => {
    if (event.event.startsWith('brief.') && event.data.brief_id === briefId) {
      void client.invalidateQueries({ queryKey: briefKey(orgId, briefId) });
    }
  });
  // The discussion reloads itself; the brief only takes its new number of messages.
  useTopic(`brief:${briefId}`, (event) => {
    const count = event.data.message_count;
    if (event.event.startsWith('message.') && typeof count === 'number') {
      client.setQueryData<Brief>(briefKey(orgId, briefId), (brief) =>
        brief ? { ...brief, message_count: count } : brief,
      );
    }
  });
  return useQuery({
    queryKey: briefKey(orgId, briefId),
    queryFn: () =>
      unwrap(
        api.GET('/api/orgs/{org_id}/briefs/{brief_id}', {
          params: { path: { org_id: orgId, brief_id: briefId } },
        }),
      ),
  });
}

function useRefresh(orgId: string) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: briefListKey(orgId) });
    void client.invalidateQueries({ queryKey: frontPageKey(orgId) });
  };
}

export function useCreateBrief(orgId: string) {
  const refresh = useRefresh(orgId);
  return useMutation({
    mutationFn: (body: BriefIn) =>
      unwrap(api.POST('/api/orgs/{org_id}/briefs', { params: { path: { org_id: orgId } }, body })),
    onSuccess: refresh,
  });
}

/** Changes a brief: only what the form changed. */
export function useEditBrief(orgId: string, briefId: string) {
  const client = useQueryClient();
  const refresh = useRefresh(orgId);
  return useMutation({
    mutationFn: (body: BriefPatch) =>
      unwrap(
        api.PATCH('/api/orgs/{org_id}/briefs/{brief_id}', {
          params: { path: { org_id: orgId, brief_id: briefId } },
          body,
        }),
      ),
    onSuccess: (brief) => {
      client.setQueryData(briefKey(orgId, briefId), brief);
      refresh();
    },
  });
}

/** Deletes a brief: it leaves la une and the list for the whole newsroom. */
export function useDeleteBrief(orgId: string, briefId: string) {
  const client = useQueryClient();
  const refresh = useRefresh(orgId);
  return useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE('/api/orgs/{org_id}/briefs/{brief_id}', {
          params: { path: { org_id: orgId, brief_id: briefId } },
        }),
      ),
    onSuccess: () => {
      client.removeQueries({ queryKey: briefKey(orgId, briefId) });
      refresh();
    },
    meta: { success: 'briefs:toast.deleted' },
  });
}
