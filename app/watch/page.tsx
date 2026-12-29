import { getPublishedVideos } from '@/lib/video-library/published';
import { newEngagementToken } from '@/lib/cpr-qr-engagement';
import CampaignPlayer from './CampaignPlayer';
import './watch.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Your Next Move | CPR Global Prospects',
  description: 'Discover recruiting, development and exposure opportunities with CPR Global Prospects.',
  robots: { index: false, follow: false },
};

export default async function WatchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const qr = params.utm_source === 'cpr_qr' && params.utm_campaign === 'street_anthem';
  const videos = await getPublishedVideos().catch(() => []);
  const matches = videos.filter(v => v.sourceType === 'file' && v.mimeType === 'video/mp4' && v.title === 'CPR Global Prospects | Street Anthem' && v.playbackUrl && v.publicPath && v.publishedAt);
  const video = matches.length === 1 ? matches[0] : null;
  const inquiryEnabled = process.env.VERCEL_ENV === 'production' && process.env.CPR_QR_INQUIRY_ENABLED === 'true' && Boolean(process.env.AIRTABLE_TOKEN);
  return <CampaignPlayer src={video?.playbackUrl ?? null} inquiryEnabled={inquiryEnabled} engagementToken={newEngagementToken(qr ? 'qr' : 'direct')} />;
}
