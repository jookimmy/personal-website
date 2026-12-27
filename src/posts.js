import { getCollection } from 'astro:content';

// Newest first. Drafts show up in `npm run dev` but not in the built site.
export async function getPosts() {
  const posts = await getCollection('writing', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.date - a.data.date);
}

export const formatDate = (date) =>
  date.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
