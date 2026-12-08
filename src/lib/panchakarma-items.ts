import { RequiredItem } from './types';

export const AYURVEDIC_OILS: string[] = [
  'Ksheerabala Taila (क्षीरबला तैल)',
  'Brahmi Taila (ब्राह्मी तैल)',
  'Dhanwantharam Taila (धन्वन्तर तैल)',
  'Mahanarayana Taila (महानारायण तैल)',
  'Kottamchukkadi Taila (कोट्टमचुक्कादि तैल)',
  'Bala Ashwagandhadi Taila (बला अश्वगंधादि तैल)',
  'Sahacharadi Taila (सहचरादि तैल)',
  'Pinda Taila (पिण्ड तैल)',
  'Murivenna Taila (मुरिवेन्ना तैल)',
  'Karpooradi Taila (कर्पूरादि तैल)',
  'Tila Taila (तिल तैल)',
  'Anu Taila (अणु तैल)',
  'Shadbindu Taila (षड्बिन्दु तैल)',
  'Jatyadi Taila (जात्यादि तैल)',
  'Chandana Bala Lakshadi Taila',
  'Triphaladi Taila (त्रिफलादि तैल)',
  'Kshirapaka / Medicated Milk',
  'Takra (Medicated Buttermilk)',
  'Mahatriphala Ghrita (महात्रिफला घृत)',
  'Guggulutiktaka Ghrita',
];

export const COMMON_CONSUMABLES: RequiredItem[] = [
  { name: 'Cotton Roll (रूई)', qty: '100 gm' },
  { name: 'Gauze Bandage (गॉज पट्टी)', qty: '2 rolls' },
  { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
  { name: 'Urad Dal / Black Gram Flour (उड़द आटा)', qty: '250 gm' },
  { name: 'Markin / Muslin Cloth (सूती कपड़ा)', qty: '1 meter' },
  { name: 'Shashtika / Njavara Rice (साठी चावल)', qty: '250 gm' },
  { name: 'Fresh Milk (गाय का दूध)', qty: '1 litre' },
  { name: 'Lemon (नींबू)', qty: '4 pcs' },
  { name: 'Grated Coconut (कद्दूकस नारियल)', qty: '1 pc' },
  { name: 'Rock Salt (सेंधा नमक)', qty: '100 gm' },
];

export const PATRA_PINDA_LEAVES: RequiredItem[] = [
  { name: 'Eranda Patra (एरंड के पत्ते)', qty: '1 bunch' },
  { name: 'Nirgundi Patra (निर्गुण्डी के पत्ते)', qty: '1 bunch' },
  { name: 'Arka Patra (आक / मदार के पत्ते)', qty: '10 leaves' },
  { name: 'Shigru Patra (सहजन के पत्ते)', qty: '1 bunch' },
  { name: 'Nimba Patra (नीम के पत्ते)', qty: '1 bunch' },
  { name: 'Chincha Patra (इमली के पत्ते)', qty: '1 bunch' },
  { name: 'Karanja Patra (करंज के पत्ते)', qty: '1 bunch' },
  { name: 'Dhatura / Vasa Patra (वासा पत्ते)', qty: '8 leaves' },
  { name: 'Lemon (नींबू)', qty: '4 pcs' },
  { name: 'Grated Coconut (नारियल)', qty: '1 pc' },
  { name: 'Cotton Cloth (सूती कपड़ा)', qty: '1 meter' },
  { name: 'Cotton Roll (रूई)', qty: '100 gm' },
];

export function getSuggestedSamagriForTherapy(therapyName: string): {
  defaultOil: string;
  items: RequiredItem[];
} {
  const n = therapyName.toLowerCase();

  if (n.includes('patra') || n.includes('ilakkizhi')) {
    return {
      defaultOil: 'Dhanwantharam Taila (धन्वन्तर तैल)',
      items: PATRA_PINDA_LEAVES,
    };
  }
  if (n.includes('shirodhara') || n.includes('dhara') || n.includes('sirovasti')) {
    return {
      defaultOil: n.includes('takra')
        ? 'Takra (Medicated Buttermilk)'
        : n.includes('ksheera')
          ? 'Kshirapaka / Medicated Milk'
          : 'Brahmi Taila (ब्राह्मी तैल)',
      items: [
        { name: 'Cotton Roll (रूई)', qty: '100 gm' },
        { name: 'Gauze Bandage (गॉज पट्टी)', qty: '1 roll' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
      ],
    };
  }
  if (
    n.includes('kativasti') ||
    n.includes('januvasti') ||
    n.includes('greeva') ||
    n.includes('urovasti') ||
    n.includes('prushta') ||
    n.includes('udara')
  ) {
    return {
      defaultOil: 'Mahanarayana Taila (महानारायण तैल)',
      items: [
        { name: 'Urad Dal / Black Gram Flour (उड़द आटा)', qty: '250 gm' },
        { name: 'Cotton Roll (रूई)', qty: '100 gm' },
        { name: 'Gauze Bandage (गॉज पट्टी)', qty: '1 roll' },
      ],
    };
  }
  if (n.includes('nasya') || n.includes('tarpana') || n.includes('netra') || n.includes('anjana')) {
    return {
      defaultOil: n.includes('tarpana') ? 'Mahatriphala Ghrita (महात्रिफला घृत)' : 'Anu Taila (अणु तैल)',
      items: [
        { name: 'Cotton Roll (रूई)', qty: '50 gm' },
        { name: 'Gauze Bandage (गॉज पट्टी)', qty: '1 roll' },
        { name: 'Urad Dal / Black Gram Flour (उड़द आटा)', qty: '100 gm' },
      ],
    };
  }
  if (n.includes('abhyanga') || n.includes('pizhichil') || n.includes('pinda')) {
    return {
      defaultOil: 'Dhanwantharam Taila (धन्वन्तर तैल)',
      items: [
        { name: 'Cotton Roll (रूई)', qty: '50 gm' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
        ...(n.includes('annalepa') || n.includes('shali') || n.includes('navara')
          ? [
              { name: 'Shashtika / Njavara Rice (साठी चावल)', qty: '250 gm' },
              { name: 'Fresh Milk (गाय का दूध)', qty: '1 litre' },
            ]
          : []),
      ],
    };
  }

  return {
    defaultOil: '',
    items: COMMON_CONSUMABLES.slice(0, 4),
  };
}
