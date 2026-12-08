export function getTherapyThumbnailUrl(therapyName: string): string {
  const n = therapyName.toLowerCase();

  if (
    n.includes('shirodhara') ||
    n.includes('takradhara') ||
    n.includes('ksheera dhara') ||
    n.includes('kashaya dhara') ||
    n.includes('sirovasti') ||
    n.includes('sirolepa') ||
    n.includes('thalapothichil') ||
    n.includes('moordha') ||
    n.includes('talam') ||
    (n.includes('pichu') && !n.includes('yoni'))
  ) {
    return '/images/therapies/shirodhara.jpg';
  }

  if (
    n.includes('pizhichil') ||
    n.includes('kayaseka') ||
    n.includes('taila daha') ||
    n.includes('ksheera dhooma')
  ) {
    return '/images/therapies/pizhichil.jpg';
  }

  if (
    n.includes('pinda') ||
    n.includes('kizhi') ||
    n.includes('annalepa') ||
    n.includes('navarakkizhi') ||
    n.includes('upanaha')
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
    n.includes('tarpana') ||
    n.includes('netra') ||
    n.includes('putapaka') ||
    n.includes('aschyotana') ||
    n.includes('anjana') ||
    n.includes('vidalaka') ||
    n.includes('pindi')
  ) {
    return '/images/therapies/kativasti.jpg';
  }

  if (
    n.includes('nasya') ||
    n.includes('karnapoorana') ||
    n.includes('gandoosha') ||
    n.includes('kavala')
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
    n.includes('jalouka') ||
    n.includes('kshara') ||
    n.includes('siravyadha') ||
    n.includes('siravedha') ||
    n.includes('prachanna') ||
    n.includes('bhedana') ||
    n.includes('eshana') ||
    n.includes('kuttanam') ||
    n.includes('bhagna') ||
    n.includes('aanchana') ||
    n.includes('bandha') ||
    n.includes('veshtanam') ||
    n.includes('lekhana')
  ) {
    return '/images/therapies/shalya.jpg';
  }

  if (
    n.includes('sweda') ||
    n.includes('avagaha') ||
    n.includes('dhoom')
  ) {
    return '/images/therapies/swedana.jpg';
  }

  return '/images/therapies/abhyanga.jpg';
}
