// The features the server shows (GET /api/features; deploy/features.env on a PC,
// deploy/k8s/features.env in production): a hidden one stays out of the interface, and its routes
// answer 404.
import { useQuery } from '@tanstack/react-query';

import { api, unwrap } from '../api/client';
import type { components } from '../api/schema';

export type Features = components['schemas']['Features'];
export type Feature = keyof Features;

export function useFeatures() {
  return useQuery({
    queryKey: ['features'],
    queryFn: () => unwrap(api.GET('/api/features')),
    // Once per visit: a change restarts the server, and a page already open sees it when reloaded.
    staleTime: Infinity,
  });
}
