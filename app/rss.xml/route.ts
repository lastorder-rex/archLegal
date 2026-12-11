import { getAllArticles } from '@/lib/guide/articles';

// 네이버 서치어드바이저 RSS 제출용 — 가이드 글 피드. 빌드 시 정적 생성.
export const dynamic = 'force-static';

const SITE = 'https://www.archlegal.co.kr';
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET() {
  const items = getAllArticles()
    .map(a => {
      const url = `${SITE}/guide/${encodeURIComponent(a.slug)}`;
      return `<item><title>${esc(a.title)}</title><link>${url}</link><guid>${url}</guid><description>${esc(a.description)}</description><category>${esc(a.category)}</category><pubDate>${new Date(`${a.datePublished}T09:00:00+09:00`).toUTCString()}</pubDate></item>`;
    })
    .join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>양성화.com 위반건축물 양성화 가이드</title><link>${SITE}/guide</link><description>불법건축물·위반건축물·특정건축물 양성화 절차, 비용, 이행강제금 가이드</description><language>ko</language>${items}</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
