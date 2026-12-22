import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import ReportsPage from './ReportsPage';
import './index.css';

const isReports = window.location.pathname.replace(/\/+$/, '') === '/reports';
if (isReports) document.title = 'Daily Reports - Central Dashboard';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Single source untuk polling seluruh dashboard (dipakai useMetrics).
      refetchInterval: 10000, // Refresh every 10 seconds
      staleTime: 5000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      {isReports ? <ReportsPage /> : <App />}
    </QueryClientProvider>
  </React.StrictMode>
);
