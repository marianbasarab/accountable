import { format } from 'date-fns'
import { PageHeader } from '../../components/PageHeader'
import { ErrorPanel, PanelSkeleton, Skeleton } from '../../components/States'
import { toDate } from '../../lib/format'
import { useDashboard, useMarkDone } from './api'
import { DealsWonChart } from './DealsWonChart'
import { FollowUps } from './FollowUps'
import { Funnel } from './Funnel'
import { PipelineBar } from './PipelineBar'
import { RecentActivity } from './RecentActivity'
import { RevenuePanel } from './RevenuePanel'

export function DashboardPage() {
  const dashboard = useDashboard()
  const markDone = useMarkDone()
  const data = dashboard.data

  return (
    <>
      <PageHeader
        title="Dashboard"
        accent={data ? format(toDate(data.today), 'EEEE, MMMM d, yyyy') : undefined}
      />
      {dashboard.isError ? (
        <ErrorPanel what="the dashboard" onRetry={() => dashboard.refetch()} />
      ) : !data ? (
        <div className="grid grid-cols-12 gap-6" aria-busy="true" aria-label="Loading">
          <div className="panel col-span-12 grid grid-cols-[300px_1fr] gap-7 px-7 py-7">
            <div className="space-y-3">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-12 w-56" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
            <Skeleton className="h-full min-h-72" />
          </div>
          <PanelSkeleton className="col-span-5 row-span-2" lines={9} />
          <PanelSkeleton className="col-span-7" lines={5} />
          <PanelSkeleton className="col-span-7" lines={3} />
        </div>
      ) : (
        <div className="grid grid-cols-12 gap-6">
          <RevenuePanel data={data} />
          <div className="col-span-12 lg:col-span-5 lg:row-span-2">
            <FollowUps
              followUps={data.follow_ups}
              today={data.today}
              onDone={(a) => markDone.mutateAsync(a.id)}
            />
          </div>
          <DealsWonChart data={data} />
          <PipelineBar data={data} />
          <Funnel data={data} />
          <RecentActivity entries={data.recent} />
        </div>
      )}
    </>
  )
}
