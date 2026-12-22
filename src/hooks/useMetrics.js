import { useQuery } from '@tanstack/react-query';

const API_URL = '/api/metrics';

async function fetchMetrics() {
  const response = await fetch(API_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch metrics (${response.status})`);
  }
  return response.json();
}

// Opsi refetch (interval/stale/retry) terpusat di QueryClientProvider
// (src/main.jsx) agar tidak ganda. Hook ini hanya deklarasi query.
export function useMetrics() {
  const { data, isLoading, isFetching, isError, error, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['metrics'],
    queryFn: fetchMetrics,
  });

  // Prefer server timestamp (aggregatedData.timestamp) agar "Updated"
  // mencerminkan data sebenarnya, bukan waktu terima di browser.
  // Lag polling ganda (server 10s + client 10s) tetap ada — ini hanya display fix.
  const serverTs = data?.timestamp ? new Date(data.timestamp) : null;

  return {
    metrics: data,
    isLoading: isLoading && !data,
    isFetching,
    isError,
    error,
    lastUpdated: serverTs || (dataUpdatedAt ? new Date(dataUpdatedAt) : null),
    oeeSource: data?.sources?.oee || null,
    refetch,
  };
}
