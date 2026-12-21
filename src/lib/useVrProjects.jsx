import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';

// Shown only if Supabase can't be reached, so you can still test the journal.
const DEMO = [
  { id: 'd1', title: 'Yarab brand identity', category_id: 'c1', description: 'Logo, colors and a poster for a handmade brand.', objectives: 'Create a warm, authentic identity.', target_audience: 'Craft lovers', role_contribution: 'Brand designer', type: 'Academic' },
  { id: 'd2', title: 'Iteru: The Living Archive', category_id: 'c2', description: 'A React game exploring Egyptian mythology level by level.', objectives: 'Make history playful.', target_audience: 'Students', role_contribution: 'Designer and developer', type: 'Academic', video_url: null },
  { id: 'd3', title: 'Expovent dashboard', category_id: 'c3', description: 'An admin dashboard for managing expo events.', objectives: 'Fast CRUD with clear data.', target_audience: 'Event organisers', role_contribution: 'Frontend developer', type: 'Academic' },
  { id: 'd4', title: 'Festival promo site', category_id: 'c3', description: 'A promo website for a university festival.', type: 'Academic' },
];
const DEMO_CATS = [
  { id: 'c1', name: 'Branding' },
  { id: 'c2', name: 'Games' },
  { id: 'c3', name: 'Websites' },
];

// Loads categories + projects (with their images) from the same Supabase tables as the portfolio site.
export function useVrProjects() {
  const [state, setState] = useState({ projects: [], categories: [], loading: true, usingDemo: false });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [c, p] = await Promise.all([
          supabase.from('categories').select('*'),
          supabase.from('projects').select('*, project_images(*)').order('created_at', { ascending: false }),
        ]);
        if (c.error) throw c.error;
        if (p.error) throw p.error;
        const catName = (x) => x.name || x.title || x.slug || 'Category';
        const catMap = new Map((c.data || []).map((x) => [x.id, catName(x)]));
        const projects = (p.data || []).map((row) => {
          const images = [...(row.project_images || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          const thumb = images.find((i) => i.id === row.thumbnail) || images[0];
          const directThumb = typeof row.thumbnail === 'string' && row.thumbnail.startsWith('http') ? row.thumbnail : null;
          return { ...row, images, categoryName: catMap.get(row.category_id) || 'Project', thumbnailUrl: (thumb && thumb.url) || directThumb || null };
        });
        projects.sort((a, b) => Number(!!b.is_featured) - Number(!!a.is_featured));
        const used = new Set(projects.map((x) => x.category_id));
        const categories = (c.data || []).filter((x) => used.has(x.id)).map((x) => ({ id: x.id, name: catName(x) }));
        if (alive) setState({ projects, categories, loading: false, usingDemo: false });
      } catch (err) {
        console.warn('VR journal: using demo data because Supabase failed:', err);
        const names = new Map(DEMO_CATS.map((x) => [x.id, x.name]));
        const projects = DEMO.map((d) => ({ ...d, images: [], categoryName: names.get(d.category_id), thumbnailUrl: null }));
        if (alive) setState({ projects, categories: DEMO_CATS, loading: false, usingDemo: true });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return state;
}