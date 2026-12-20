import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '../../api/client';
import { useTopic } from '../../api/realtime';
import type { components } from '../../api/schema';
import { orgKey } from '../orgs/api';

export type PronoSummary = components['schemas']['PronoSummary'];
export type PronoListItem = components['schemas']['PronoListItem'];
export type PronoDetail = components['schemas']['PronoDetail'];
export type PronoIn = components['schemas']['PronoIn'];
export type PronoPatch = components['schemas']['PronoPatch'];
export type PronoEvent = components['schemas']['PronoEventOut'];
/** What an edit can no longer change once someone bet (`locked_fields`). */
export type LockedField = PronoDetail['locked_fields'][number];
export type Bet = components['schemas']['BetOut'];
export type BetIn = components['schemas']['BetIn'];
export type Section = components['schemas']['SectionOut'];
export type Message = components['schemas']['MessageOut'];

/** The kinds whose bets pick one of the answers: a choice, yes or no, and « QUI ? », whose
 *  answers are members of the newsroom. */
export const picksAnAnswer = (kind: PronoSummary['kind']) =>
  kind === 'choice' || kind === 'yes_no' || kind === 'member';

export const pronoKey = (orgId: string, pronoId: string) => ['prono', orgId, pronoId] as const;
export const pronoListKey = (orgId: string) => ['pronos', orgId] as const;
/** What a discussion is under: a prono, or a brief; the same discussion under both. */
export type Thread = { kind: 'prono' | 'brief'; id: string };
export const messagesKey = (orgId: string, thread: Thread) =>
  ['messages', orgId, thread.kind, thread.id] as const;

export function useSections(orgId: string) {
  return useQuery({
    queryKey: ['sections', orgId],
    queryFn: () =>
      unwrap(api.GET('/api/orgs/{org_id}/sections', { params: { path: { org_id: orgId } } })),
  });
}

/** The newsroom's pronos in some states, the newest first, by pages of `limit` (the server's
 *  page size without it); `enabled: false` waits. */
export function usePronoList(
  orgId: string,
  states: string[],
  { section, enabled = true, limit }: { section?: string; enabled?: boolean; limit?: number } = {},
) {
  const client = useQueryClient();
  // New pronos, bets and state changes of the newsroom refresh the lists.
  useTopic(`org:${orgId}`, (event) => {
    if (event.event.startsWith('prono.') || event.event === 'bet.placed') {
      void client.invalidateQueries({ queryKey: pronoListKey(orgId) });
    }
  });
  return useInfiniteQuery({
    queryKey: [...pronoListKey(orgId), states, section ?? null, limit ?? null],
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/orgs/{org_id}/pronos', {
          params: {
            path: { org_id: orgId },
            query: {
              state: states,
              ...(section ? { section } : {}),
              ...(limit ? { limit } : {}),
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.next_cursor,
  });
}

export function useProno(orgId: string, pronoId: string) {
  const client = useQueryClient();
  useTopic(`prono:${pronoId}`, (event) => {
    // The discussion reloads itself; the prono only takes its new number of messages.
    if (event.event.startsWith('message.')) {
      const count = event.data.message_count;
      if (typeof count === 'number') {
        client.setQueryData<PronoDetail>(pronoKey(orgId, pronoId), (prono) =>
          prono ? { ...prono, message_count: count } : prono,
        );
      }
      return;
    }
    void client.invalidateQueries({ queryKey: pronoKey(orgId, pronoId) });
  });
  return useQuery({
    queryKey: pronoKey(orgId, pronoId),
    queryFn: () =>
      unwrap(
        api.GET('/api/orgs/{org_id}/pronos/{prono_id}', {
          params: { path: { org_id: orgId, prono_id: pronoId } },
        }),
      ),
  });
}

export function useCreateProno(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: PronoIn) =>
      unwrap(api.POST('/api/orgs/{org_id}/pronos', { params: { path: { org_id: orgId } }, body })),
    onSuccess: () => client.invalidateQueries({ queryKey: pronoListKey(orgId) }),
  });
}

/** Changes a prono: only what the form changed, which its history keeps. */
export function useEditProno(orgId: string, pronoId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: PronoPatch) =>
      unwrap(
        api.PATCH('/api/orgs/{org_id}/pronos/{prono_id}', {
          params: { path: { org_id: orgId, prono_id: pronoId } },
          body,
        }),
      ),
    onSuccess: (prono) => {
      client.setQueryData(pronoKey(orgId, pronoId), prono);
      void client.invalidateQueries({ queryKey: pronoListKey(orgId) });
      void client.invalidateQueries({ queryKey: ['front-page', orgId] });
    },
  });
}

/** Deletes a cancelled prono: it leaves the lists and la une, and its page answers 404. The
 *  screen that asked goes on to the list; the others hear `prono.deleted`. */
export function useDeleteProno(orgId: string, pronoId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE('/api/orgs/{org_id}/pronos/{prono_id}', {
          params: { path: { org_id: orgId, prono_id: pronoId } },
        }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: pronoListKey(orgId) });
      void client.invalidateQueries({ queryKey: ['front-page', orgId] });
    },
    meta: { success: 'pronos:toast.deleted' },
  });
}

export function usePlaceBet(orgId: string, pronoId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: BetIn) =>
      unwrap(
        api.POST('/api/orgs/{org_id}/pronos/{prono_id}/bets', {
          params: { path: { org_id: orgId, prono_id: pronoId } },
          body,
        }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: pronoKey(orgId, pronoId) });
      void client.invalidateQueries({ queryKey: orgKey(orgId) });
    },
  });
}

export function useUpload(orgId: string) {
  return useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return unwrap(
        api.POST('/api/orgs/{org_id}/uploads', {
          params: { path: { org_id: orgId } },
          // openapi-fetch sends FormData as is.
          body: body as unknown as { file: string },
          bodySerializer: (value) => value as unknown as FormData,
        }),
      );
    },
    // The image's field says what went wrong.
    meta: { quiet: true },
  });
}

export function useProposalDecision(orgId: string, pronoId: string) {
  const client = useQueryClient();
  const settled = () => {
    void client.invalidateQueries({ queryKey: pronoKey(orgId, pronoId) });
    void client.invalidateQueries({ queryKey: pronoListKey(orgId) });
    void client.invalidateQueries({ queryKey: ['front-page', orgId] });
  };
  const path = { org_id: orgId, prono_id: pronoId };
  return {
    validate: useMutation({
      mutationFn: (baseGain: number) =>
        unwrap(
          api.POST('/api/orgs/{org_id}/pronos/{prono_id}/validate', {
            params: { path },
            body: { base_gain: baseGain },
          }),
        ),
      onSuccess: settled,
      meta: { success: 'pronos:toast.validated' },
    }),
    reject: useMutation({
      mutationFn: (reason: string) =>
        unwrap(
          api.POST('/api/orgs/{org_id}/pronos/{prono_id}/reject', {
            params: { path },
            body: { reason: reason.trim() || null },
          }),
        ),
      onSuccess: settled,
      meta: { success: 'pronos:toast.rejected' },
    }),
  };
}

/** Adds (`on`) or takes back one's reaction with an emoji, any one (research.md J21). */
export function useReact(orgId: string, pronoId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ emoji, on }: { emoji: string; on: boolean }) => {
      const params = { path: { org_id: orgId, prono_id: pronoId, emoji } };
      await unwrap(
        on
          ? api.PUT('/api/orgs/{org_id}/pronos/{prono_id}/reactions/{emoji}', { params })
          : api.DELETE('/api/orgs/{org_id}/pronos/{prono_id}/reactions/{emoji}', { params }),
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: pronoKey(orgId, pronoId) }),
  });
}

/** The discussion of a prono (US14) or of a brief: the latest messages first loaded, older
 *  pages on demand; `message.*` events of its topic reload what is on screen. */
export function useMessages(orgId: string, thread: Thread) {
  const client = useQueryClient();
  useTopic(`${thread.kind}:${thread.id}`, (event) => {
    if (event.event.startsWith('message.')) {
      void client.invalidateQueries({ queryKey: messagesKey(orgId, thread) });
    }
  });
  return useInfiniteQuery({
    queryKey: messagesKey(orgId, thread),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const query = pageParam ? { before: pageParam } : {};
      return unwrap(
        thread.kind === 'prono'
          ? api.GET('/api/orgs/{org_id}/pronos/{prono_id}/messages', {
              params: { path: { org_id: orgId, prono_id: thread.id }, query },
            })
          : api.GET('/api/orgs/{org_id}/briefs/{brief_id}/messages', {
              params: { path: { org_id: orgId, brief_id: thread.id }, query },
            }),
      );
    },
    // The next page holds the older messages, before the oldest one shown.
    getNextPageParam: (page) => (page.has_more ? (page.items[0]?.id ?? null) : null),
  });
}

export function useDiscussion(orgId: string, thread: Thread) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: messagesKey(orgId, thread) });
  const onProno = thread.kind === 'prono';
  const prono = { org_id: orgId, prono_id: thread.id };
  const brief = { org_id: orgId, brief_id: thread.id };
  return {
    write: useMutation({
      mutationFn: ({ body, mentions }: { body: string; mentions: string[] }) =>
        unwrap(
          onProno
            ? api.POST('/api/orgs/{org_id}/pronos/{prono_id}/messages', {
                params: { path: prono },
                body: { body, mentions },
              })
            : api.POST('/api/orgs/{org_id}/briefs/{brief_id}/messages', {
                params: { path: brief },
                body: { body, mentions },
              }),
        ),
      onSuccess: refresh,
    }),
    like: useMutation({
      mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
        const onPronoPath = { path: { ...prono, message_id: id } };
        const onBriefPath = { path: { ...brief, message_id: id } };
        await unwrap(
          onProno
            ? on
              ? api.PUT('/api/orgs/{org_id}/pronos/{prono_id}/messages/{message_id}/like', {
                  params: onPronoPath,
                })
              : api.DELETE('/api/orgs/{org_id}/pronos/{prono_id}/messages/{message_id}/like', {
                  params: onPronoPath,
                })
            : on
              ? api.PUT('/api/orgs/{org_id}/briefs/{brief_id}/messages/{message_id}/like', {
                  params: onBriefPath,
                })
              : api.DELETE('/api/orgs/{org_id}/briefs/{brief_id}/messages/{message_id}/like', {
                  params: onBriefPath,
                }),
        );
      },
      onSettled: refresh,
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        await unwrap(
          onProno
            ? api.DELETE('/api/orgs/{org_id}/pronos/{prono_id}/messages/{message_id}', {
                params: { path: { ...prono, message_id: id } },
              })
            : api.DELETE('/api/orgs/{org_id}/briefs/{brief_id}/messages/{message_id}', {
                params: { path: { ...brief, message_id: id } },
              }),
        );
      },
      onSettled: refresh,
    }),
  };
}
