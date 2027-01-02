import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';

export default function Board() {
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-[24px] font-semibold leading-[1.25] tracking-[-0.02em] text-[#16201D]">
          Board
        </h1>
        <p className="text-[15px] text-[#5B6662]">
          Track every saved and active application across pipeline stages.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Pipeline view coming soon</CardTitle>
          <CardDescription>
            The 5-column Kanban board (To apply, Applied, Interview, Offer, Declined) is scheduled for Phase 3.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-[15px] leading-[1.55] text-[#5B6662]">
            In the meantime, continue updating statuses from Applications or Discover.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
