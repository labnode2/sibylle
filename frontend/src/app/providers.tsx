import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { ClickFireworks } from '../ui/Fireworks';
import { Snow } from '../ui/Snow';
import { Toaster } from '../ui/Toaster';
import { PreferencesProvider } from './preferences';
import { queryClient } from './queryClient';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        {children}
        <Snow />
        <ClickFireworks />
        <Toaster />
      </PreferencesProvider>
    </QueryClientProvider>
  );
}
