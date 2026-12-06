import { loadDiscountMonitor } from '@/lib/discounts/loadMonitor';
import { NextRequest, NextResponse } from 'next/server';

/**
 * GET /api/balance/discount-monitor
 * ?at=2026-11-15T10:00 — engine სხვა მომენტზე
 * ?refresh=1 — Balance კეშის იძულებითი განახლება (Sync now)
 */
export async function GET(req: NextRequest) {
  try {
    const at = req.nextUrl.searchParams.get('at') || undefined;
    const refresh =
      req.nextUrl.searchParams.get('refresh') === '1' ||
      req.nextUrl.searchParams.get('refresh') === 'true';

    if (at) {
      const parsed = new Date(at);
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json(
          { ok: false as const, error: 'Invalid at timestamp' },
          { status: 400 }
        );
      }
    }

    const data = await loadDiscountMonitor({
      at,
      refresh,
      authHeader: req.headers.get('authorization'),
    });
    return NextResponse.json({ ok: true as const, ...data });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('[discount-monitor]', message);
    return NextResponse.json(
      { ok: false as const, error: message },
      { status: 502 }
    );
  }
}
