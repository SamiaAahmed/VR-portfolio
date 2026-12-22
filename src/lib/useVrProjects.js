import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';

// Change this if your images are in a Storage bucket with another name.
const BUCKET = 'project-images';

const fullUrl = (u) => (!u ? null : /^https?:/.test(u) ? u : supabase.storage.from(BUCKET).getPublicUrl(u).data.publicUrl);

export default function useVrProjects() {
  const [state, setState] = useState({ status: 'loading', categories: [], projects: [], error: '' });

  useEffect(() => {
    async function load() {
      const [p, c, i] = await Promise.all([
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
        supabase.from('categories').select('*'),
        supabase.from('project_images').select('*'),
      ]);
      if (p.error) return setState({ status: 'error', categories: [], projects: [], error: p.error.message });
      if (i.error || !i.data?.length) console.warn('VR images: project_images returned nothing', i.error?.message);
      const images = i.data ?? [];
      const names = Object.fromEntries((c.data ?? []).map((x) => [x.id, x.name]));
      const projects = p.data.map((r) => {
        const img = images.find((x) => x.id === r.thumbnail) || images.find((x) => x.project_id === r.id);
        return {
          id: r.id,
          title: r.short_name || r.title || 'Untitled',
          category: names[r.category_id] ?? '',
          description: r.description || r.overview || '',
          sections: [['Overview', r.overview], ['Objectives', r.objectives], ['Who it is for', r.target_audience], ['Research', r.process_research], ['Design', r.process_design], ['Outcome', r.outcome], ['My role', r.role_contribution]].filter((s) => s[1]),
          video: r.video_url,
          image: fullUrl(img?.url),
          featured: r.hero_order != null,
          order: r.hero_order ?? Infinity,
        };
      });
      projects.sort((x, y) => (x.order === y.order ? 0 : x.order - y.order));
      if (!projects.some((x) => x.featured)) projects.slice(0, 3).forEach((x) => (x.featured = true));
      setState({ status: 'ready', categories: Object.values(names), projects, error: '' });
    }
    load();
  }, []);

  return state;
}