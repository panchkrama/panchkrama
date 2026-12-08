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

async function compressImageForFreeTier(file: File, maxDim: number, quality: number): Promise<Blob> {
  if (typeof window === 'undefined') return file;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(file);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(file);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => resolve(blob || file),
          'image/jpeg',
          quality
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadAssetFile(
  bucket: 'therapist-photos' | 'hospital-logos' | 'panchakarma-gallery',
  file: File,
  filePrefix: string
): Promise<string> {
  const client = getSupabaseClient();
  // Compress client-side before upload to preserve Supabase Free Tier Storage & Egress quota
  const maxDim = bucket === 'panchakarma-gallery' ? 720 : 320;
  const compressed = await compressImageForFreeTier(file, maxDim, 0.78);
  const path = `${filePrefix}-${Date.now()}.jpg`;
  const { error } = await client.storage.from(bucket).upload(path, compressed, {
    upsert: true,
    contentType: 'image/jpeg',
    cacheControl: '31536000',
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
