import type { APIRoute } from 'astro';
import { fetchPoster } from '../../lib/letterboxd';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const poster = await fetchPoster(url.searchParams.get('slug') ?? '').catch(() => null);
  if (!poster) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });

  return new Response(null, { status: 302, headers: {
    Location: poster,
    'Cache-Control': 'public, max-age=3600',
    'Vercel-CDN-Cache-Control': 'public, s-maxage=86400',
  } });
};
