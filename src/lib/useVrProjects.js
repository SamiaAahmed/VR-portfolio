import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';

// Loads EVERY category and EVERY project straight from Supabase. No placeholder or fallback projects.
const byOrder = (a, b) =>
  (a.sort_order ?? a.position ?? 0) - (b.sort_order ?? b.position ?? 0) || String(a.name).localeCompare(String(b.name));

const ordered = (q) =>
  q.order('hero_order', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false });

function toProject(row, categoryName) {
  return {
    id: row.id,
    slug: row.slug ?? row.id,
    title: row.short_name || row.title || 'Untitled',
    description: row.description ?? '',
    overview: row.overview ?? '',
    objectives: row.objectives ?? '',
    audience: row.target_audience ?? '',
    research: row.process_research ?? '',
    design: row.process_design ?? '',
    outcome: row.outcome ?? '',
    role: row.role_contribution ?? '',
    type: row.type ?? '',
    videoUrl: row.video_url ?? '',
    deployment: row.deployment ?? '',
    category: categoryName ?? '',
    image: row.thumb?.url ?? row.thumbUrl ?? null,
  };
}

export default function useVrProjects() {
  const [state, setState] = useState({ status: 'loading', categories: [], projects: [], error: '' });

  useEffect(() => {
    let dead = false;

    async function load() {
      const catsRes = await supabase.from('categories').select('*');
      const cats = (catsRes.data ?? []).filter((c) => c.name).sort(byOrder);
      const catById = Object.fromEntries(cats.map((c) => [c.id, c.name]));

      let res = await ordered(
        supabase
          .from('projects')
          .select('*, category:categories(name), thumb:project_images!projects_thumbnail_fkey(url)')
      );

      // fallback if the joins are not available: plain rows, then look the thumbnails up separately
      if (res.error) {
        console.warn('VR: join failed, using plain query:', res.error.message);
        res = await ordered(supabase.from('projects').select('*'));
        if (!res.error && res.data?.length) {
          const ids = res.data.map((r) => r.thumbnail).filter(Boolean);
          if (ids.length) {
            const imgs = await supabase.from('project_images').select('id, url').in('id', ids);
            const urlById = Object.fromEntries((imgs.data ?? []).map((i) => [i.id, i.url]));
            res.data = res.data.map((r) => ({ ...r, thumbUrl: urlById[r.thumbnail] ?? null }));
          }
        }
      }

      if (dead) return;
      if (res.error) {
        setState({ status: 'error', categories: [], projects: [], error: res.error.message });
        return;
      }

      const projects = (res.data ?? []).map((r) => toProject(r, r.category?.name ?? catById[r.category_id]));
      setState({ status: 'ready', categories: cats.map((c) => c.name), projects, error: '' });
    }

    load();
    return () => {
      dead = true;
    };
  }, []);

  return state;
}