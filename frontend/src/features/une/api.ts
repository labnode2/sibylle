import { useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '../../api/client';
import { useTopic } from '../../api/realtime';
import type { components } from '../../api/schema';

export type FrontPage = components['schemas']['FrontPage'];
export type FrontProno = components['schemas']['FrontProno'];
/** An open prono or a brief of la une, the most recently published first. */
export type FrontStory = FrontPage['stories'][number];
export type LatestResult = components['schemas']['LatestResult'];

export const frontPageKey = (orgId: string) => ['front-page', orgId] as const;

// Everything la une shows moves with these events of the newsroom, its pronos' and its briefs'.
const REFRESHING = ['bet.placed', 'leaderboard.changed', 'season.closed'];

export function useFrontPage(orgId: string) {
  const client = useQueryClient();
  useTopic(`org:${orgId}`, (event) => {
    if (
      event.event.startsWith('prono.') ||
      event.event.startsWith('brief.') ||
      REFRESHING.includes(event.event)
    ) {
      void client.invalidateQueries({ queryKey: frontPageKey(orgId) });
    }
  });
  return useQuery({
    queryKey: frontPageKey(orgId),
    queryFn: () =>
      unwrap(api.GET('/api/orgs/{org_id}/front-page', { params: { path: { org_id: orgId } } })),
  });
}
