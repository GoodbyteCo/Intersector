import type { APIRoute } from 'astro';
import { fetchPoster, ListError } from '../../lib/letterboxd';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  let poster;
  try {
    poster = await fetchPoster(url.searchParams.get('slug') ?? '');
  } catch (error) {
    const message = error instanceof ListError ? error.message : 'Could not load Letterboxd poster data.';
    console.warn(message, error instanceof Error ? error.name : '');
    return Response.json({ error: message }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!poster) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });

  return new Response(null, { status: 302, headers: {
    Location: poster,
    'Cache-Control': 'public, max-age=3600',
    'Vercel-CDN-Cache-Control': 'public, s-maxage=86400',
  } });
};
