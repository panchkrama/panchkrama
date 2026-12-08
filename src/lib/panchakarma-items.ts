import { RequiredItem, TherapyMaster } from './types';

export const NO_OIL_LABEL = 'None (तेल आवश्यक नहीं)';
export const NO_ITEMS_LABEL = 'None (कोई सामग्री आवश्यक नहीं)';
export const NONE_REQUIRED_ITEM: RequiredItem = {
  name: NO_ITEMS_LABEL,
  qty: 'Not Required',
};

export function isNoneOil(oil?: string | null): boolean {
  const v = (oil ?? '').trim().toLowerCase();
  return !v || v === NO_OIL_LABEL.toLowerCase() || v === '__none__' || v === 'none';
}

export function isNoneItemsList(items?: RequiredItem[] | null): boolean {
  return Boolean(
    items &&
      items.length > 0 &&
      items.every((i) => i.name === NO_ITEMS_LABEL || i.name === '__NONE__')
  );
}

export function filterRealItems(items?: RequiredItem[] | null): RequiredItem[] {
  return (items ?? []).filter((i) => i.name !== NO_ITEMS_LABEL && i.name !== '__NONE__');
}

export const AYURVEDIC_OILS: string[] = [
  'Any Oil (कोई भी तेल)',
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
  'Bilwa Taila (बिल्व तैल)',
  'Irimedadi Taila (इरिमेदादि तैल)',
  'Chandana Bala Lakshadi Taila',
  'Triphaladi Taila (त्रिफलादि तैल)',
  'Kshirapaka / Medicated Milk (क्षीरपाक)',
  'Takra / Medicated Buttermilk (तक्र)',
  'Dashamoola Kashaya (दशमूल क्वाथ)',
  'Triphala Kashaya (त्रिफला क्वाथ)',
  'Mahatriphala Ghrita (महात्रिफला घृत)',
  'Jeevantyadi Ghrita (जीवन्त्यादि घृत)',
  'Guggulutiktaka Ghrita (गुग्गुलुतिक्तक घृत)',
  'Kolakulathadi Choorna (कोलकुलत्थादि चूर्ण)',
  'Triphala Choorna (त्रिफला चूर्ण)',
  'Saindhava + Madhu + Sneha (बस्ति द्रव्य)',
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
  { name: 'River Sand / Valuka (साफ बालू/रेत)', qty: '500 gm' },
  { name: 'Haridra / Turmeric Powder (हल्दी चूर्ण)', qty: '50 gm' },
  { name: 'Honey / Madhu (शुद्ध शहद)', qty: '100 gm' },
  { name: 'Disposable Gloves / Underpad (दस्ताने व शीट)', qty: '1 pc' },
];

export const PATRA_PINDA_LEAVES: RequiredItem[] = [
  { name: 'Eranda Patra (एरंड के पत्ते)', qty: '1 bunch' },
  { name: 'Nirgundi Patra (निर्गुण्डी के पत्ते)', qty: '1 bunch' },
  { name: 'Arka Patra (आक / मदार के पत्ते)', qty: '10 leaves' },
  { name: 'Shigru Patra (सहजन के पत्ते)', qty: '1 bunch' },
  { name: 'Nimba Patra (नीम के पत्ते)', qty: '1 bunch' },
  { name: 'Chincha Patra (इमली के पत्ते)', qty: '1 bunch' },
  { name: 'Karanja Patra (करंज के पत्ते)', qty: '1 bunch' },
  { name: 'Lemon (नींबू)', qty: '4 pcs' },
  { name: 'Grated Coconut (कद्दूकस नारियल)', qty: '1 pc' },
  { name: 'Rock Salt (सेंधा नमक)', qty: '50 gm' },
  { name: 'Markin / Muslin Cloth (सूती कपड़ा)', qty: '1 meter' },
  { name: 'Cotton Roll (रूई)', qty: '100 gm' },
];

export interface TherapyBlueprint {
  defaultOil: string;
  items: RequiredItem[];
  summary: string;
  defaultInstructions: string;
}

export function getSuggestedSamagriForTherapy(therapyName: string): TherapyBlueprint {
  const n = therapyName.toLowerCase();

  // 1. Dhara / Shirodhara / Sirovasti / Sirolepa / Moordha
  if (n.includes('takradhara')) {
    return {
      defaultOil: '',
      items: [
        { name: 'Fresh Buttermilk / Curd (ताज़ा दही/तक्र हेतु)', qty: '1 litre' },
        { name: 'Amalaki Choorna (आमलकी चूर्ण)', qty: '100 gm' },
        { name: 'Cotton Roll (रूई)', qty: '100 gm' },
        { name: 'Gauze Bandage (गॉज पट्टी)', qty: '1 roll' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
      ],
      summary:
        'माथे पर औषधीय तक्र (मट्ठा) की निरंतर धारा डाली जाती है; तनाव, अनिद्रा व त्वचा रोगों में लाभकारी। (Continuous medicated buttermilk stream on forehead.)',
      defaultInstructions:
        'थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy) • ठंडा पानी, दही, तला-भुना व खट्टा न खाएं (Avoid Cold/Curd/Fried)',
    };
  }

  if (n.includes('ksheera dhara')) {
    return {
      defaultOil: '',
      items: [
        { name: 'Fresh Milk (गाय का दूध)', qty: '1 litre' },
        { name: 'Cotton Roll (रूई)', qty: '100 gm' },
        { name: 'Gauze Bandage (गॉज पट्टी)', qty: '1 roll' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
      ],
      summary:
        'गुनगुने औषधीय दूध (क्षीरपाक) की निरंतर धारा सिर या शरीर पर डालकर शीतलता व आराम दिया जाता है। (Gentle warm medicated milk stream therapy.)',
      defaultInstructions:
        'थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy) • दिन में न सोएं व तेज हवा से बचें (Avoid Day Sleep & Cold Wind)',
    };
  }

  if (n.includes('kashaya dhara')) {
    return {
      defaultOil: '',
      items: [
        { name: 'Herbal Kwath Choorna (क्वाथ चूर्ण)', qty: '250 gm' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
        { name: 'Cotton Roll (रूई)', qty: '50 gm' },
      ],
      summary:
        'गर्म हर्बल क्वाथ (काढ़े) की धारा शरीर या प्रभावित अंग पर डालकर सूजन व जकड़न कम की जाती है। (Warm herbal decoction pouring therapy.)',
      defaultInstructions:
        'गर्म पानी पिएं (Drink Warm Water) • दिन में न सोएं व तेज हवा से बचें (Avoid Day Sleep & Cold Wind)',
    };
  }

  if (n.includes('shirodhara') || n.includes('sirovasti') || n.includes('sirolepa') || n.includes('thalapothichil') || n.includes('moordha') || n.includes('talam') || (n.includes('pichu') && !n.includes('yoni'))) {
    return {
      defaultOil: n.includes('sirolepa') || n.includes('thalapothichil') ? '' : 'Brahmi Taila (ब्राह्मी तैल)',
      items: [
        { name: 'Cotton Roll (रूई)', qty: '100 gm' },
        { name: 'Gauze Bandage (गॉज पट्टी)', qty: '2 rolls' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
        ...(n.includes('sirovasti')
          ? [{ name: 'Urad Dal / Black Gram Flour (उड़द आटा)', qty: '250 gm' }]
          : []),
        ...(n.includes('sirolepa') || n.includes('thalapothichil')
          ? [
              { name: 'Amalaki / Herbal Paste (आमलकी लेप हेतु)', qty: '100 gm' },
              { name: 'Plantain / Banana Leaf (केले का पत्ता)', qty: '1 pc' },
            ]
          : []),
      ],
      summary:
        n.includes('sirovasti')
          ? 'सिर पर चमड़े की टोपी लगाकर गुनगुना औषधीय तेल कुछ समय तक रोका जाता है। (Warm medicated oil retained gently over the scalp.)'
          : n.includes('sirolepa') || n.includes('thalapothichil')
            ? 'सिर पर औषधीय लेप रखकर पत्ते से ढका जाता है, जिससे मानसिक शांति व सिरदर्द में राहत मिलती है। (Cooling herbal paste wrap on scalp.)'
            : 'माथे/सिर पर गुनगुने औषधीय तेल की शांत धारा या लेप किया जाता है। (Calming warm herbal oil stream/application on forehead/head.)',
      defaultInstructions:
        'थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy) • दिन में न सोएं व तेज हवा से बचें (Avoid Day Sleep & Cold Wind)',
    };
  }

  // 2. Pizhichil / Kayaseka / Taila Daha
  if (n.includes('pizhichil') || n.includes('kayaseka') || n.includes('taila daha') || n.includes('dhanyamladhara')) {
    return {
      defaultOil: n.includes('dhanyamladhara') ? 'Dashamoola Kashaya (दशमूल क्वाथ)' : 'Dhanwantharam Taila (धन्वन्तर तैल)',
      items: [
        { name: 'Soft Cotton Cloth Pieces (सूती कपड़े के टुकड़े)', qty: '4 pcs' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
        { name: 'Cotton Roll (रूई)', qty: '100 gm' },
      ],
      summary:
        'गुनगुने औषधीय तेल/द्रव को सूती कपड़े से निचोड़कर पूरे शरीर या अंग पर निरंतर धारा के रूप में डाला जाता है। (Continuous warm oil bath / rhythmic pouring over body.)',
      defaultInstructions:
        'हल्का गर्म भोजन / मूंग दाल खिचड़ी लें (Light Warm Food) • गर्म पानी पिएं (Drink Warm Water)',
    };
  }

  // 3. Pinda Sweda variants (Patra, Choorna, Baluka/Valuka, Dhanya, Dhanyamla, Jambeera, Annalepa/Shali, Mansa)
  if (n.includes('patra') || n.includes('ilakkizhi')) {
    return {
      defaultOil: 'Dhanwantharam Taila (धन्वन्तर तैल)',
      items: PATRA_PINDA_LEAVES,
      summary:
        'औषधीय पत्तियों को तेल में पकाकर बनी गर्म पोटली (किझी) से शरीर पर सिकाई की जाती है; दर्द व जकड़न दूर होती है। (Warm herbal leaf bolus fomentation.)',
      defaultInstructions:
        'गर्म पानी पिएं (Drink Warm Water) • दिन में न सोएं व तेज हवा से बचें (Avoid Day Sleep & Cold Wind)',
    };
  }

  if (n.includes('baluka') || n.includes('valuka') || n.includes('manaikkizhi')) {
    return {
      defaultOil: '',
      items: [
        { name: 'River Sand / Valuka (साफ बालू/रेत)', qty: '500 gm' },
        { name: 'Markin / Muslin Cloth (सूती कपड़ा)', qty: '1 meter' },
        { name: 'Rock Salt (सेंधा नमक)', qty: '50 gm' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '1 pc' },
      ],
      summary:
        'गर्म साफ बालू (रेत) की पोटली से सूखी सिकाई की जाती है, जो जोड़ों की सूजन व आमवात में बहुत लाभकारी है। (Dry heated sand bolus fomentation for joint swelling.)',
      defaultInstructions:
        'हल्का गर्म भोजन / मूंग दाल खिचड़ी लें (Light Warm Food) • ठंडा पानी, दही, तला-भुना व खट्टा न खाएं (Avoid Cold/Curd/Fried)',
    };
  }

  if (n.includes('annalepa') || n.includes('shali') || n.includes('navara') || n.includes('mansa pinda') || n.includes('mansakkizhi')) {
    return {
      defaultOil: 'Bala Ashwagandhadi Taila (बला अश्वगंधादि तैल)',
      items: [
        { name: 'Shashtika / Njavara Rice (साठी चावल)', qty: '250 gm' },
        { name: 'Fresh Milk (गाय का दूध)', qty: '1 litre' },
        { name: 'Bala Root Kwath / Herbs (बलामूल क्वाथ)', qty: '100 gm' },
        { name: 'Markin / Muslin Cloth (सूती कपड़ा)', qty: '1 meter' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
      ],
      summary:
        'दूध व क्वाथ में पके साठी चावल की गुनगुनी पोटली से मांसपेशियों को पोषण व शक्ति देने वाली मालिश/सिकाई की जाती है। (Nourishing warm milk-rice bolus massage.)',
      defaultInstructions:
        'गर्म पानी पिएं (Drink Warm Water) • थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy)',
    };
  }

  if (n.includes('choorna') || n.includes('podikkizhi') || n.includes('dhanya') || n.includes('jambeera') || n.includes('narangakkizhi')) {
    return {
      defaultOil: 'Kottamchukkadi Taila (कोट्टमचुक्कादि तैल)',
      items: [
        ...(n.includes('jambeera') || n.includes('narangakkizhi')
          ? [{ name: 'Lemon (नींबू)', qty: '6 pcs' }]
          : [{ name: 'Herbal Choorna / Dhanya Powder (चूर्ण/धान्य)', qty: '250 gm' }]),
        { name: 'Markin / Muslin Cloth (सूती कपड़ा)', qty: '1 meter' },
        { name: 'Rock Salt (सेंधा नमक)', qty: '50 gm' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
      ],
      summary:
        'औषधीय चूर्ण या नींबू/धान्य की गर्म पोटली से शरीर या जोड़ों की सिकाई करके वात-कफ दर्द कम किया जाता है। (Warm herbal powder/lemon bolus fomentation.)',
      defaultInstructions:
        'गर्म पानी पिएं (Drink Warm Water) • दिन में न सोएं व तेज हवा से बचें (Avoid Day Sleep & Cold Wind)',
    };
  }

  // 4. Local Oil Pool Vastis (Kativasti, Januvasti, Greeva, Urovasti, Prushta, Udara)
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
        { name: 'Soft Cotton Towel (तौलिया)', qty: '1 pc' },
      ],
      summary:
        'कमर, घुटने, गर्दन या प्रभावित हिस्से पर उड़द आटे की रिंग बनाकर उसमें गुनगुना औषधीय तेल भरा जाता है। (Warm medicated oil pooled inside a black-gram dough ring on the joint/spine.)',
      defaultInstructions:
        'गर्म पानी पिएं (Drink Warm Water) • थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy)',
    };
  }

  // 5. Netra / Eye Procedures (Tarpana, Netradhara, Putapaka, Aschyotana, Anjana, Vidalaka, Pindi, Bhedana)
  if (
    n.includes('tarpana') ||
    n.includes('netra') ||
    n.includes('akshi') ||
    n.includes('putapaka') ||
    n.includes('aschyotana') ||
    n.includes('anjana') ||
    n.includes('vidalaka') ||
    n.includes('pindi') ||
    n.includes('bhedana')
  ) {
    const usesGhrita = n.includes('tarpana') || n.includes('putapaka');
    return {
      defaultOil: usesGhrita ? 'Mahatriphala Ghrita (महात्रिफला घृत)' : '',
      items: [
        ...(n.includes('tarpana') || n.includes('putapaka')
          ? [{ name: 'Urad Dal / Black Gram Flour (उड़द आटा)', qty: '100 gm' }]
          : []),
        { name: 'Cotton Roll (रूई)', qty: '50 gm' },
        { name: 'Gauze Bandage (गॉज पट्टी)', qty: '1 roll' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '1 pc' },
      ],
      summary:
        n.includes('tarpana') || n.includes('putapaka')
          ? 'आंखों के चारों ओर उड़द आटे का घेरा बनाकर गुनगुना औषधीय घृत भरा जाता है, जिससे आंखों की रोशनी व थकान में आराम मिलता है। (Medicated ghee eye bath inside gentle dough rings.)'
          : 'आंखों की स्वच्छता व दृष्टि सुधार हेतु औषधीय ड्रॉप्स, धारा या शीतल लेप किया जाता है। (Specialized soothing Ayurvedic eye procedure.)',
      defaultInstructions:
        'थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy) • दिन में न सोएं व तेज हवा से बचें (Avoid Day Sleep & Cold Wind)',
    };
  }

  // 6. Nasya / Karna / Oral (Nasya, Karnapoorana, Gandoosha, Kavala, Dhoomapana, Dhoopana)
  if (n.includes('nasya')) {
    return {
      defaultOil: 'Anu Taila (अणु तैल)',
      items: [
        { name: 'Cotton Roll (रूई)', qty: '50 gm' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '1 pc' },
        { name: 'Warm Saline / Tissue (साफ टिश्यू/कपड़ा)', qty: '1 pc' },
      ],
      summary:
        'चेहरे व गले की हल्की मालिश व भाप के बाद नाक में औषधीय तेल की बूंदें डाली जाती हैं; माइग्रेन, साइनस व सिर के रोगों में लाभकारी। (Medicated nasal drops after mild facial massage & steam.)',
      defaultInstructions:
        'खाली पेट आएं (Come Empty Stomach) • गर्म पानी पिएं (Drink Warm Water)',
    };
  }

  if (n.includes('karnapoorana') || n.includes('gandoosha') || n.includes('kavala') || n.includes('dhoom')) {
    return {
      defaultOil: n.includes('karnapoorana')
        ? 'Bilwa Taila (बिल्व तैल)'
        : n.includes('gandoosha') || n.includes('kavala')
          ? 'Irimedadi Taila (इरिमेदादि तैल)'
          : '',
      items: [
        { name: 'Cotton Roll (रूई)', qty: '50 gm' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '1 pc' },
      ],
      summary: n.includes('karnapoorana')
        ? 'कान में गुनगुने औषधीय तेल की बूंदें डालकर थोड़ी देर रखा जाता है। (Warm medicated oil ear therapy.)'
        : n.includes('gandoosha') || n.includes('kavala')
          ? 'मुंह में औषधीय तेल या काढ़ा भरकर कुल्ला/धारण किया जाता है, जो मसूड़ों व गले के लिए उत्तम है। (Therapeutic herbal oil/decoction gargle.)'
          : 'औषधीय जड़ी-बूटियों का नियंत्रित हर्बल धूम्र/सिकाई दिया जाता है। (Controlled herbal medicated smoke/fumigation.)',
      defaultInstructions:
        'गर्म पानी पिएं (Drink Warm Water) • ठंडा पानी, दही, तला-भुना व खट्टा न खाएं (Avoid Cold/Curd/Fried)',
    };
  }

  // 7. Vasti / Rectal & Yoni Procedures
  if (n.includes('vasti') || n.includes('nirooha') || n.includes('yoni') || n.includes('kshalana')) {
    return {
      defaultOil: n.includes('kashaya') || n.includes('nirooha') ? 'Dashamoola Kashaya (दशमूल क्वाथ)' : 'Saindhava + Madhu + Sneha (बस्ति द्रव्य)',
      items: [
        { name: 'Cotton Roll (रूई)', qty: '100 gm' },
        { name: 'Disposable Gloves / Underpad (दस्ताने व शीट)', qty: '1 pc' },
        ...(n.includes('kashaya') || n.includes('nirooha')
          ? [
              { name: 'Honey / Madhu (शुद्ध शहद)', qty: '100 gm' },
              { name: 'Rock Salt (सेंधा नमक)', qty: '50 gm' },
            ]
          : []),
        { name: 'Soft Cotton Towel (तौलिया)', qty: '1 pc' },
      ],
      summary: n.includes('yoni')
        ? 'स्त्री रोगों व स्थानीय स्वच्छता हेतु गुनगुने औषधीय क्वाथ या तेल से प्रक्षालन/पिचु चिकित्सा की जाती है। (Specialized gynecological Ayurvedic herbal wash/tampon therapy.)'
        : 'गुदा मार्ग से औषधीय तेल या काढ़ा देकर वात दोष का शोधन किया जाता है; कमर दर्द, कब्ज व जोड़ों में अत्यंत उपयोगी। (Medicated herbal enema therapy to balance Vata.)',
      defaultInstructions:
        n.includes('kashaya') || n.includes('nirooha')
          ? 'खाली पेट आएं (Come Empty Stomach) • हल्का गर्म भोजन / मूंग दाल खिचड़ी लें (Light Warm Food)'
          : 'हल्का गर्म भोजन / मूंग दाल खिचड़ी लें (Light Warm Food) • गर्म पानी पिएं (Drink Warm Water)',
    };
  }

  // 8. Shodhana (Vamana, Virechana, Snehapana, Takrapana)
  if (n.includes('vamana') || n.includes('virechana') || n.includes('snehapana') || n.includes('takrapana')) {
    return {
      defaultOil: n.includes('snehapana') ? 'Guggulutiktaka Ghrita (गुग्गुलुतिक्तक घृत)' : '',
      items: [
        { name: 'Fresh Milk (गाय का दूध)', qty: '1 litre' },
        { name: 'Honey / Madhu (शुद्ध शहद)', qty: '100 gm' },
        { name: 'Rock Salt (सेंधा नमक)', qty: '50 gm' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
      ],
      summary: n.includes('vamana') || n.includes('virechana')
        ? 'डॉक्टर की देखरेख में शरीर के संचित दोषों को बाहर निकालने की प्रमुख पंचकर्म शोधन प्रक्रिया। (Doctor-supervised classical internal detoxification therapy.)'
        : 'शोधन पूर्व औषधीय घृत या तक्र पिलाकर शरीर को तैयार किया जाता है। (Medicated internal oleation / preparation before detox.)',
      defaultInstructions:
        'खाली पेट आएं (Come Empty Stomach) • हल्का गर्म भोजन / मूंग दाल खिचड़ी लें (Light Warm Food) • गर्म पानी पिएं (Drink Warm Water)',
    };
  }

  // 9. Abhyanga / Abhyanga Sweda / Udwartana / Lepa / Upanaha / Swedana / Avagaha
  if (n.includes('udwartana') || n.includes('lepa') || n.includes('mukhalepa') || n.includes('upanaha')) {
    return {
      defaultOil: '',
      items: [
        { name: 'Herbal Choorna / Lepa Powder (औषधीय चूर्ण)', qty: '200 gm' },
        { name: 'Markin / Muslin Cloth (सूती कपड़ा)', qty: '1 meter' },
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
      ],
      summary: n.includes('udwartana')
        ? 'औषधीय चूर्ण से ऊपर की दिशा में मालिश की जाती है; मोटापा, आलस्य व कफ-त्वचा रोगों में बहुत असरदार। (Upward herbal powder massage for metabolism & tone.)'
        : 'प्रभावित हिस्से या चेहरे पर औषधीय लेप/पट्टी लगाकर सूजन व त्वचा विकार कम किए जाते हैं। (Medicated herbal poultice / paste application.)',
      defaultInstructions:
        'गर्म पानी पिएं (Drink Warm Water) • ठंडा पानी, दही, तला-भुना व खट्टा न खाएं (Avoid Cold/Curd/Fried)',
    };
  }

  if (n.includes('abhyanga') || n.includes('nadi sweda') || n.includes('avagaha') || n.includes('ksheera dhooma')) {
    return {
      defaultOil: n.includes('abhyanga') ? 'Dhanwantharam Taila (धन्वन्तर तैल)' : '',
      items: [
        { name: 'Soft Cotton Towel (तौलिया)', qty: '2 pcs' },
        { name: 'Cotton Roll (रूई)', qty: '50 gm' },
        ...(n.includes('ksheera dhooma') ? [{ name: 'Fresh Milk (गाय का दूध)', qty: '500 ml' }] : []),
      ],
      summary: n.includes('sweda') || n.includes('avagaha') || n.includes('dhooma')
        ? 'गर्म औषधीय भाप या टब स्नान द्वारा पसीना लाकर शरीर की जकड़न व दर्द कम किया जाता है। (Therapeutic herbal steam / medicated tub bath.)'
        : 'गुनगुने औषधीय तेल से पूरे शरीर या अंग की लयबद्ध मालिश कर रक्तसंचार व मांसपेशियों को आराम दिया जाता है। (Rhythmic warm herbal oil massage.)',
      defaultInstructions:
        'गर्म पानी पिएं (Drink Warm Water) • थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy)',
    };
  }

  // 10. Doctor Shalya / Parasurgical / Cupping / Marma / Bandaging
  if (
    n.includes('agnikarma') ||
    n.includes('jalouka') ||
    n.includes('kshara') ||
    n.includes('siravyadha') ||
    n.includes('siravedha') ||
    n.includes('prachanna') ||
    n.includes('cupping') ||
    n.includes('eshana') ||
    n.includes('kuttanam') ||
    n.includes('bhagna') ||
    n.includes('bandha') ||
    n.includes('veshtanam') ||
    n.includes('lekhana') ||
    n.includes('aanchana') ||
    n.includes('marma') ||
    n.includes('neurotherapy')
  ) {
    const isDryManual =
      n.includes('marma') || n.includes('neurotherapy') || n.includes('aanchana');
    return {
      defaultOil: '',
      items: isDryManual
        ? []
        : [
            { name: 'Gauze Bandage (गॉज पट्टी)', qty: '2 rolls' },
            { name: 'Cotton Roll (रूई)', qty: '100 gm' },
            { name: 'Haridra / Turmeric Powder (हल्दी चूर्ण)', qty: '50 gm' },
            { name: 'Disposable Gloves / Underpad (दस्ताने व शीट)', qty: '1 pc' },
          ],
      summary: n.includes('cupping')
        ? 'नियंत्रित सक्शन कप लगाकर स्थानीय रक्तसंचार बढ़ाया व दर्द-सूजन कम की जाती है। (Therapeutic cupping procedure for localized pain relief.)'
        : n.includes('jalouka') || n.includes('siravyadha') || n.includes('siravedha') || n.includes('prachanna')
          ? 'डॉक्टर की देखरेख में दूषित रक्त निष्कासन (रक्तमोक्षण) द्वारा सूजन, दर्द व त्वचा विकार का उपचार। (Doctor-supervised therapeutic bloodletting / leech therapy.)'
          : n.includes('marma') || n.includes('neurotherapy') || n.includes('aanchana')
            ? 'शरीर के प्रमुख मर्म बिंदुओं/नाड़ियों पर नियंत्रित दबाव या ट्रैक्शन द्वारा दर्द निवारण। (Specialized Marma point / traction therapy.)'
            : 'आयुर्वेदिक विशेषज्ञ डॉक्टर द्वारा की जाने वाली विशिष्ट शल्य/अग्निकर्म/क्षार प्रक्रिया। (Doctor-performed specialized Ayurvedic clinical procedure.)',
      defaultInstructions:
        'थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy) • ठंडा पानी, दही, तला-भुना व खट्टा न खाएं (Avoid Cold/Curd/Fried)',
    };
  }

  return {
    defaultOil: '',
    items: [],
    summary:
      'आयुर्वेदिक चिकित्सक द्वारा निर्धारित पंचकर्म उपचार। (Prescribed Panchakarma session by your AYUSH doctor.)',
    defaultInstructions:
      'गर्म पानी पिएं (Drink Warm Water) • थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy)',
  };
}

/**
 * Uniform blueprint resolver: merges Hospital Admin's customizations on `therapies_master`
 * on top of the built-in 95-therapy encyclopaedia defaults.
 */
export function getTherapyBlueprint(
  therapyName: string,
  therapyRecord?: TherapyMaster | null
): TherapyBlueprint {
  const fallback = getSuggestedSamagriForTherapy(therapyName || therapyRecord?.name || '');
  if (!therapyRecord) return fallback;

  const hasCustomItems =
    Array.isArray(therapyRecord.default_required_items) &&
    therapyRecord.default_required_items.length > 0;

  const rawDefaultOil = therapyRecord.default_oil?.trim() ?? '';
  const resolvedOil =
    rawDefaultOil.length > 0
      ? isNoneOil(rawDefaultOil)
        ? ''
        : rawDefaultOil
      : fallback.defaultOil;

  return {
    defaultOil: resolvedOil,
    items: hasCustomItems ? therapyRecord.default_required_items! : fallback.items,
    summary: therapyRecord.therapy_summary?.trim()
      ? therapyRecord.therapy_summary.trim()
      : fallback.summary,
    defaultInstructions: therapyRecord.default_instructions?.trim()
      ? therapyRecord.default_instructions.trim()
      : fallback.defaultInstructions,
  };
}
