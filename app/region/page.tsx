import type { Metadata } from 'next';
import Link from 'next/link';
import { Building2, CalendarClock, Gavel, MapPin, Search, ShieldCheck, TrendingUp } from 'lucide-react';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { getSupabaseAdminClient } from '@/lib/utils/supabase-admin';
import { SEOUL_DISTRICTS } from '@/lib/constants/seoul-districts';
import { getDistrictRanking, getSeoulYearlyTotals, formatEokKrw } from '@/lib/stats/enforcement-penalty';
import { DistrictMap } from '@/components/region/DistrictMap';
import { RegionConsultationCta } from '@/components/region/RegionConsultationCta';

export const revalidate = 86400;

export const metadata: Metadata = {
  title: '서울시 불법건축물·위반건축물 양성화 — 자치구별 현황 | 양성화.com',
  description:
    '서울특별시 25개 자치구별 위반건축물(불법건축물) 등재 현황과 양성화 절차·이행강제금을 한눈에. 우리 동네 위반건축물 건수를 확인하고 내 집 주소로 즉시 진단하세요.',
  alternates: { canonical: 'https://www.archlegal.co.kr/region' },
};

// 특별조치법(법률 제21820호) 시행·유효기간 만료일 — docs/legalization-special-act-current.md
const ACT_START = Date.UTC(2026, 11, 17);
const ACT_END = Date.UTC(2028, 5, 16);

async function getCounts(): Promise<Record<string, number>> {
  const sb = getSupabaseAdminClient();
  const entries = await Promise.all(
    SEOUL_DISTRICTS.map(async d => {
      const { count } = await sb
        .from('violation_buildings')
        .select('*', { count: 'exact', head: true })
        .eq('sigungu_cd', d.code);
      return [d.code, count ?? 0] as const;
    })
  );
  return Object.fromEntries(entries);
}

/** KST 오늘 기준 남은 일수 (ISR 하루 1회 재생성 → 하루 단위 정확도) */
function daysUntil(utcMidnight: number): number {
  const kstToday = Math.floor((Date.now() + 9 * 3600_000) / 86400_000) * 86400_000;
  return Math.round((utcMidnight - kstToday) / 86400_000);
}

export default async function RegionIndexPage() {
  const [counts, yearly] = await Promise.all([getCounts(), getSeoulYearlyTotals()]);
  const latest = yearly[yearly.length - 1];
  const penaltyByName = new Map(
    (latest ? await getDistrictRanking(latest.report_year) : []).map(r => [r.region_name, r])
  );

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const ranked = SEOUL_DISTRICTS.map(d => ({ ...d, count: counts[d.code] || 0 })).sort((a, b) => b.count - a.count);
  const max = ranked[0]?.count || 1;
  const top = ranked[0];
  const maxYearAmount = Math.max(1, ...yearly.map(y => y.assessment_amount_thousand_krw));

  const toStart = daysUntil(ACT_START);
  const actBadge = toStart > 0 ? `시행 D-${toStart}` : `신청 마감 D-${Math.max(0, daysUntil(ACT_END))}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: '서울시에 위반건축물이 얼마나 있나요?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: `서울특별시 25개 자치구의 건축물대장상 위반건축물은 약 ${total.toLocaleString()}건으로 집계되며, ${top.name}이(가) ${top.count.toLocaleString()}건으로 가장 많습니다.`,
        },
      },
      {
        '@type': 'Question',
        name: '서울 위반건축물도 양성화가 가능한가요?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: '특정건축물 정리에 관한 특별조치법(2026.12.17 시행, 2028.6.16까지 18개월 한시) 대상이라면 양성화가 가능할 수 있습니다. 완공시점·면적·구역 기준에 따라 달라지므로 주소 기반 진단을 권합니다.',
        },
      },
      ...(latest
        ? [
            {
              '@type': 'Question',
              name: '서울시 이행강제금은 얼마나 부과되나요?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: `서울시에서는 ${latest.report_year}년 기준 이행강제금이 약 ${latest.assessment_count.toLocaleString()}건, ${formatEokKrw(latest.assessment_amount_thousand_krw)} 부과되었습니다.`,
              },
            },
          ]
        : []),
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader />
      <main className="min-h-screen bg-muted/30">
        {/* 헤더 */}
        <section className="border-b border-border bg-background">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                  <MapPin className="h-3.5 w-3.5" aria-hidden />
                  서울특별시 · 자치구별 현황
                </p>
                <Link
                  href="/special-act"
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground hover:opacity-90"
                >
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                  특별조치법 {actBadge}
                </Link>
              </div>
              <h1 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight text-foreground sm:text-3xl">
                서울시 위반건축물 양성화 대시보드
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
                건축물대장상 위반건축물 등재 현황과 이행강제금 부과 통계를 자치구별로 확인하세요.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/?address=open"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-extrabold text-primary-foreground shadow-lg shadow-primary/20 transition hover:opacity-90"
              >
                <Search className="h-4 w-4" aria-hidden />
                내 집 주소로 진단
              </Link>
              <Link
                href="/check"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-card px-5 text-sm font-bold text-foreground transition hover:border-primary hover:text-primary"
              >
                1분 자가진단
              </Link>
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          {/* KPI */}
          <section aria-label="서울시 위반건축물 핵심 지표" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi icon={Building2} label="등재 위반건축물" value={`${total.toLocaleString()}건`} sub="서울 25개 자치구 합계" />
            <Kpi
              icon={MapPin}
              label="최다 자치구"
              value={top.name}
              sub={`${top.count.toLocaleString()}건 · ${Math.round((top.count / Math.max(1, total)) * 100)}%`}
            />
            {latest ? (
              <Kpi
                icon={Gavel}
                label={`${latest.report_year}년 이행강제금 부과`}
                value={formatEokKrw(latest.assessment_amount_thousand_krw)}
                sub={`${latest.assessment_count.toLocaleString()}건`}
              />
            ) : (
              <Kpi icon={Gavel} label="자치구 평균" value={`${Math.round(total / 25).toLocaleString()}건`} />
            )}
            <Kpi icon={CalendarClock} label="특별조치법 신청 마감" value="2028.6.16" sub="2026.12.17 시행 · 18개월 한시" />
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* 자치구 순위 */}
            <section aria-labelledby="rank-title" className="rounded-2xl border border-border bg-card p-4 sm:p-6 lg:col-span-2">
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="rank-title" className="text-lg font-extrabold text-foreground">
                  자치구별 위반건축물 순위
                </h2>
                <p className="text-xs text-muted-foreground">구를 누르면 상세 현황</p>
              </div>
              <ol className="mt-4 space-y-1">
                {ranked.map((d, i) => {
                  const p = penaltyByName.get(d.name);
                  return (
                    <li key={d.code}>
                      <Link
                        href={`/region/${encodeURIComponent(d.name)}`}
                        className="group grid grid-cols-[1.5rem_4.5rem_1fr_auto] items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-muted sm:grid-cols-[1.5rem_5rem_1fr_4.5rem_5rem]"
                      >
                        <span className={`text-xs font-bold tabular-nums ${i < 5 ? 'text-primary' : 'text-muted-foreground'}`}>
                          {i + 1}
                        </span>
                        <span className="truncate text-sm font-semibold text-foreground group-hover:text-primary">{d.name}</span>
                        <span className="h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                          <span
                            className={`block h-full rounded-full ${i < 5 ? 'bg-primary' : 'bg-primary/40'}`}
                            style={{ width: `${(d.count / max) * 100}%` }}
                          />
                        </span>
                        <span className="text-right text-sm font-bold tabular-nums text-foreground">
                          {d.count.toLocaleString()}
                        </span>
                        <span className="hidden text-right text-xs tabular-nums text-muted-foreground sm:block">
                          {p ? formatEokKrw(p.assessment_amount_thousand_krw) : '-'}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-3 text-xs text-muted-foreground">
                막대=등재 위반건축물 수(건)
                {latest && <span className="hidden sm:inline"> · 오른쪽={latest.report_year}년 이행강제금 부과액</span>}
              </p>
            </section>

            <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
              {/* 이행강제금 추이 */}
              {yearly.length > 0 && (
                <section aria-labelledby="trend-title" className="rounded-2xl border border-border bg-card p-4 sm:p-6">
                  <h2 id="trend-title" className="flex items-center gap-2 text-lg font-extrabold text-foreground">
                    <TrendingUp className="h-5 w-5 text-primary" aria-hidden />
                    서울 이행강제금 부과액
                  </h2>
                  <ul className="mt-5 flex h-40 items-end gap-2">
                    {yearly.map(y => (
                      <li key={y.report_year} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                        <span className="text-[10px] font-semibold tabular-nums text-muted-foreground">
                          {formatEokKrw(y.assessment_amount_thousand_krw)}
                        </span>
                        <span
                          className={`w-full rounded-t-md ${y === latest ? 'bg-primary' : 'bg-primary/40'}`}
                          style={{ height: `${(y.assessment_amount_thousand_krw / maxYearAmount) * 75}%` }}
                          aria-hidden
                        />
                        <span className="text-xs font-semibold tabular-nums text-foreground">{y.report_year}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs leading-5 text-muted-foreground">
                    위반이 시정될 때까지 이행강제금은 매년 반복 부과될 수 있습니다.{' '}
                    <Link href="/enforcement-stats" className="font-semibold text-primary underline-offset-4 hover:underline">
                      통계 자세히
                    </Link>
                    {' · '}
                    <Link href="/calc" className="font-semibold text-primary underline-offset-4 hover:underline">
                      내 이행강제금 계산
                    </Link>
                  </p>
                </section>
              )}

              {/* 상담 CTA */}
              <section className="rounded-2xl border border-primary/30 bg-primary/5 p-5 text-center sm:p-6">
                <ShieldCheck className="mx-auto h-8 w-8 text-primary" aria-hidden />
                <h2 className="mt-2 text-lg font-extrabold text-foreground">우리 집도 대상일까?</h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  주소만 넣으면 위반 등재 여부와 양성화 가능성을 바로 확인합니다.
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <Link
                    href="/?address=open"
                    className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-6 text-base font-extrabold text-primary-foreground transition hover:opacity-90"
                  >
                    내 집 주소로 진단
                  </Link>
                  <RegionConsultationCta region="서울시" />
                </div>
              </section>
            </div>
          </div>

          {/* 자치구 바로가기 */}
          <section aria-labelledby="grid-title" className="rounded-2xl border border-border bg-card p-4 sm:p-6">
            <h2 id="grid-title" className="text-lg font-extrabold text-foreground">
              우리 동네 바로가기
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {[...ranked]
                .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
                .map(d => (
                  <li key={d.code}>
                    <Link
                      href={`/region/${encodeURIComponent(d.name)}`}
                      className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 transition hover:border-primary hover:shadow-sm hover:ring-1 hover:ring-primary"
                    >
                      <DistrictMap name={d.name} className="h-8 w-11 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-foreground">{d.name}</span>
                        <span className="block text-xs text-muted-foreground">{d.count.toLocaleString()}건</span>
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>

          <p className="text-xs leading-5 text-muted-foreground">
            출처: 브이월드 건축물정보(위반건축물 표기) 집계, 서울시 이행강제금 부과·징수 현황. 등재 건수는 건축물대장 기준이며 실제 위반 여부·양성화 가능성은 개별 진단이 필요합니다.
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: typeof Building2;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <Icon className="h-4 w-4 text-primary" aria-hidden />
        {label}
      </p>
      <p className="mt-2 truncate text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">{value}</p>
      {sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
