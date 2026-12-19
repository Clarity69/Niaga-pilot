import type { ReactNode } from 'react';
import { Card } from '../../components/ui/Card';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { Skeleton } from '../../components/ui/Skeleton';

/** Kerangka kartu grafik dengan judul, status loading (skeleton) dan error yang jujur. */
export function ChartCard({
  title,
  subtitle,
  loading,
  error,
  onRetry,
  children,
  className = '',
  height = 'h-72',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  children: ReactNode;
  className?: string;
  height?: string;
}) {
  return (
    <Card className={`flex flex-col p-5 ${className}`}>
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-ink-900">{title}</h2>
        {subtitle && <p className="text-xs text-ink-500">{subtitle}</p>}
      </div>
      {error ? (
        <ErrorBanner message={error} onRetry={onRetry} />
      ) : loading ? (
        <Skeleton className={`${height} w-full`} />
      ) : (
        <div className={height}>{children}</div>
      )}
    </Card>
  );
}
