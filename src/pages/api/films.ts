import type { APIRoute } from 'astro';
import { fetchPage, ListError } from '../../lib/letterboxd';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  try {
    const page = await fetchPage(url.searchParams.get('source') ?? '', Number(url.searchParams.get('page') ?? 1));
    return Response.json(page, { headers: {
      'Cache-Control': 'public, max-age=60',
      'Vercel-CDN-Cache-Control': 'public, s-maxage=300',
    } });
  } catch (error) {
    const failure = error instanceof ListError ? error :
      new ListError('Could not reach Letterboxd. Please try again in a moment.', 502);
    return Response.json({ error: failure.message }, {
      status: failure.status, headers: { 'Cache-Control': 'no-store' },
    });
  }
};
