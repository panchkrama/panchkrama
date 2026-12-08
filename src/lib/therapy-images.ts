export interface TherapyPhotoPreset {
  id: string;
  label: string;
  url: string;
}

export const THERAPY_PHOTO_PRESETS: TherapyPhotoPreset[] = [
  { id: 'shirodhara', label: 'Shirodhara / Dhara', url: '/images/therapies/shirodhara.jpg' },
  { id: 'abhyanga', label: 'Abhyanga / Tailadhara', url: '/images/therapies/abhyanga.jpg' },
  { id: 'pizhichil', label: 'Pizhichil / Kayaseka', url: '/images/therapies/pizhichil.jpg' },
  { id: 'shiro-abhyanga', label: 'Shiro / Moordha Taila', url: '/images/therapies/shiro-abhyanga.jpg' },
  { id: 'patra-pinda', label: 'Pinda Sweda / Potli', url: '/images/therapies/patra-pinda.jpg' },
  { id: 'udwartana', label: 'Udwartana / Choorna / Lepa', url: '/images/therapies/udwartana.jpg' },
  { id: 'kativasti', label: 'Kati / Janu / Udara Vasti', url: '/images/therapies/kativasti.jpg' },
  { id: 'netra-tarpana', label: 'Netra Tarpana / Eye', url: '/images/therapies/netra-tarpana.jpg' },
  { id: 'nasya', label: 'Nasya / Karna / Oral', url: '/images/therapies/nasya.jpg' },
  { id: 'basti', label: 'Vasti / Yoni Therapy', url: '/images/therapies/basti.jpg' },
  { id: 'shodhana', label: 'Vamana / Virechana', url: '/images/therapies/shodhana.jpg' },
  { id: 'shalya', label: 'Shalya / Agnikarma', url: '/images/therapies/shalya.jpg' },
  { id: 'cupping', label: 'Cupping / Raktamokshana', url: '/images/therapies/cupping.jpg' },
  { id: 'swedana', label: 'Swedana / Steam', url: '/images/therapies/swedana.jpg' },
];

export function getTherapyThumbnailUrl(
  therapyName: string,
  customImageUrl?: string | null
): string {
  if (customImageUrl && customImageUrl.trim()) {
    return customImageUrl.trim();
  }
  const n = therapyName.toLowerCase();

  // Head / Eye specific
  if (
    n.includes('tarpana') ||
    n.includes('netra') ||
    n.includes('akshi') ||
    n.includes('putapaka') ||
    n.includes('aschyotana') ||
    n.includes('anjana') ||
    n.includes('vidalaka') ||
    n.includes('bhedana')
  ) {
    return '/images/therapies/netra-tarpana.jpg';
  }

  if (
    n.includes('moordha') ||
    n.includes('talam') ||
    n.includes('sirolepa') ||
    n.includes('thalapothichil') ||
    (n.includes('pichu') && !n.includes('yoni'))
  ) {
    return '/images/therapies/shiro-abhyanga.jpg';
  }

  if (
    n.includes('shirodhara') ||
    n.includes('takradhara') ||
    n.includes('ksheera dhara') ||
    n.includes('kashaya dhara') ||
    n.includes('sirovasti')
  ) {
    return '/images/therapies/shirodhara.jpg';
  }

  if (n.includes('cupping') || n.includes('jalouka') || n.includes('siravyadha') || n.includes('siravedha') || n.includes('prachanna')) {
    return '/images/therapies/cupping.jpg';
  }

  if (
    n.includes('udwartana') ||
    n.includes('lepa') ||
    n.includes('mukhalepa') ||
    n.includes('upanaha') ||
    n.includes('choorna')
  ) {
    return '/images/therapies/udwartana.jpg';
  }

  if (
    n.includes('pizhichil') ||
    n.includes('kayaseka') ||
    n.includes('taila daha') ||
    n.includes('dhanyamladhara')
  ) {
    return '/images/therapies/pizhichil.jpg';
  }

  if (
    n.includes('pinda') ||
    n.includes('kizhi') ||
    n.includes('annalepa') ||
    n.includes('navarakkizhi') ||
    n.includes('valuka') ||
    n.includes('baluka')
  ) {
    return '/images/therapies/patra-pinda.jpg';
  }

  if (
    n.includes('kativasti') ||
    n.includes('januvasti') ||
    n.includes('greeva') ||
    n.includes('urovasti') ||
    n.includes('prushta') ||
    n.includes('udara') ||
    n.includes('pindi')
  ) {
    return '/images/therapies/kativasti.jpg';
  }

  if (
    n.includes('nasya') ||
    n.includes('karnapoorana') ||
    n.includes('gandoosha') ||
    n.includes('kavala') ||
    n.includes('dhoomapana') ||
    n.includes('dhoopana')
  ) {
    return '/images/therapies/nasya.jpg';
  }

  if (
    n.includes('kashaya vasti') ||
    n.includes('nirooha') ||
    n.includes('matra vasti') ||
    n.includes('tail vasti') ||
    n.includes('yoni') ||
    n.includes('kshalana')
  ) {
    return '/images/therapies/basti.jpg';
  }

  if (
    n.includes('vamana') ||
    n.includes('virechana') ||
    n.includes('snehapana') ||
    n.includes('takrapana')
  ) {
    return '/images/therapies/shodhana.jpg';
  }

  if (
    n.includes('agnikarma') ||
    n.includes('kshara') ||
    n.includes('eshana') ||
    n.includes('kuttanam') ||
    n.includes('bhagna') ||
    n.includes('aanchana') ||
    n.includes('bandha') ||
    n.includes('veshtanam') ||
    n.includes('lekhana') ||
    n.includes('marma') ||
    n.includes('neurotherapy')
  ) {
    return '/images/therapies/shalya.jpg';
  }

  if (
    n.includes('sweda') ||
    n.includes('avagaha') ||
    n.includes('ksheera dhooma')
  ) {
    return '/images/therapies/swedana.jpg';
  }

  return '/images/therapies/abhyanga.jpg';
}

/**
 * Client-side compression so Admin therapy thumbnails stay tiny (~10 KB)
 * and preserve Supabase free-tier bandwidth & storage quota.
 */
export async function compressTherapyPhotoFile(file: File): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxW = 320;
      const scale = Math.min(1, maxW / Math.max(1, img.width));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const cleanName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
          resolve(new File([blob], cleanName, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.72
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}
