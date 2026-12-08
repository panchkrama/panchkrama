import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url && key && url.startsWith('http'));
}

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }
  if (!cachedClient) {
    cachedClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
  }
  return cachedClient;
}

export async function uploadAssetFile(
  bucket: 'therapist-photos' | 'hospital-logos' | 'panchakarma-gallery',
  file: File,
  filePrefix: string
): Promise<string> {
  const client = getSupabaseClient();
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${filePrefix}-${Date.now()}.${ext}`;
  const { error } = await client.storage.from(bucket).upload(path, file, {
    upsert: true,
    contentType: file.type,
  });
  if (error) {
    throw new Error(`Storage upload failed (${bucket}): ${error.message}`);
  }
  const { data } = client.storage.from(bucket).getPublicUrl(path);
  if (!data?.publicUrl) {
    throw new Error('Failed to obtain public URL from Supabase Storage.');
  }
  return data.publicUrl;
}
