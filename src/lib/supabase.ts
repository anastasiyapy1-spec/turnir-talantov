import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  'https://' + 'api.tvorbudni.ru';

const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBidnF5d2F6amFpZ29rbnp0enRlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4Nzk1NzgsImV4cCI6MjExMTQ1NTU3OH0.GZ15Ui_gkaO25b-KBDfrt0LbaS5jzlpCKf2vT9vUAs4';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
