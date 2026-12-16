import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@mantine/spotlight/styles.css';
import './styles.css';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CompanyProvider } from './lib/company';
import { NavProvider } from './lib/nav';
import { theme } from './theme';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000 } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme}>
      <Notifications position="bottom-left" autoClose={2500} limit={3} />
      <QueryClientProvider client={queryClient}>
        <CompanyProvider>
          <NavProvider>
            <App />
          </NavProvider>
        </CompanyProvider>
      </QueryClientProvider>
    </MantineProvider>
  </StrictMode>,
);
