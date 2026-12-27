import Link from 'next/link';
import { WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F8F6F1] px-4 py-12">
      <Card className="w-full max-w-md border-[#E5E0D8] bg-white">
        <CardContent className="flex flex-col items-center space-y-4 p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F3EFE8] text-[#55614C]">
            <WifiOff className="h-5 w-5" />
          </div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C7E6E]">
            Offline Mode
          </p>
          <h1 className="font-editorial text-2xl text-[#1C1C1B]">
            Connection paused
          </h1>
          <p className="text-sm leading-relaxed text-[#68645C]">
            My Digital Wardrobe keeps personal photographs and private database records out of public
            service-worker caches. Reconnect to view signed images and sync changes with Supabase.
          </p>
          <Button asChild variant="dark" className="mt-2">
            <Link href="/">Try Reconnecting</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
