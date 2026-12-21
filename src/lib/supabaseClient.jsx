import { createClient } from '@supabase/supabase-js';

const url = (process.env.REACT_APP_SUPABASE_URL || '')
  .trim()
  .replace(/^["']|["']$/g, '')
  .replace(/\/rest\/v1\/?$/, '')
  .replace(/\/+$/, '');

const key = (process.env.REACT_APP_SUPABASE_ANON_KEY || '')
  .trim()
  .replace(/^["']|["']$/g, '');

if (!url || !key) {
  console.error(
    'Missing Supabase env vars. Add REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY to .env (project root) and restart npm start.'
  );
}

export const supabase = createClient(url || 'http://localhost', key || 'missing-key');