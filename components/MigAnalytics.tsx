'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';

// 광고대행사 요청 부정클릭 감시 스크립트(MIG Analytics, 외부 업체).
// 외부 스크립트라 광고 유입용 공개 페이지에서만 로드한다(결제·관리자·개인정보 화면 제외).
// ponytail: SPA 이동 시 한번 로드된 스크립트는 메모리에 남음. 결제 카드입력은 토스 iframe이라 접근 불가.
const ALLOWED_PREFIXES = [
  '/special-act',
  '/guide',
  '/check',
  '/calc',
  '/enforcement-stats',
  '/region',
  '/campaign',
  '/card-news',
  '/qna',
  '/about',
  '/landing',
  '/press',
  '/procedure'
];

export function MigAnalytics() {
  const pathname = usePathname() ?? '';
  const allowed = pathname === '/' || ALLOWED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!allowed) return null;

  return (
    <Script
      id="mig-analytics"
      src="https://www.mig-analytics.com/one/62b8ddb6-76c0-4967-b46b-a92a98d3ff67.js"
      strategy="lazyOnload"
    />
  );
}
