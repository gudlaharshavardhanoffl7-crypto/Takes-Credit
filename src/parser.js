// Deterministic, offline-friendly parser for common Indian shop speech.
export const FRACTIONS = new Map([
  ['paav', .25], ['pav', .25], ['pavu', .25], ['pao', .25],
  ['aadha', .5], ['adha', .5], ['ara', .5], ['ardha', .5],
  ['pauna', .75], ['muppaavu', .75], ['muppavu', .75],
  ['sava', 1.25], ['sawa', 1.25], ['dedh', 1.5], ['dedha', 1.5], ['okatinara', 1.5],
  ['dhai', 2.5], ['ढाई', 2.5], ['rendunnara', 2.5],
  ['ek', 1], ['one', 1], ['do', 2], ['two', 2], ['teen', 3], ['tin', 3], ['naalugu', 4], ['nalugu', 4], ['aidu', 5], ['paanch', 5], ['char', 4], ['charu', 4]
]);

export function normalizeSpokenNumber(value) {
  const s = String(value ?? '').toLowerCase().trim();
  if (FRACTIONS.has(s)) return FRACTIONS.get(s);
  const mixed = s.match(/^(\d+(?:\.\d+)?)\s*(?:and\s*)?([a-z\u0900-\u097f]+)$/i);
  if (mixed && FRACTIONS.has(mixed[2])) return Number(mixed[1]) + FRACTIONS.get(mixed[2]);
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function normalizeUnit(unit = '') {
  const u = unit.toLowerCase().replace(/[.]/g, '');
  if (['g','gm','gram','grams','గ్రా','గ్రాములు'].includes(u)) return {unit:'kg', factor:.001};
  if (['kg','kilo','kilos','kilola','kilolu','kilogram','kilograms','కిలో','కిలోలు'].includes(u)) return {unit:'kg', factor:1};
  if (['ml','milliliter','milliliters','మిల్లీ'].includes(u)) return {unit:'liter', factor:.001};
  if (['l','ltr','liter','litre','liters','litres','లీటర్'].includes(u)) return {unit:'liter', factor:1};
  if (['dozen','doz','డజన్'].includes(u)) return {unit:'piece', factor:12};
  if (['piece','pieces','pc','pcs','పీస్'].includes(u)) return {unit:'piece', factor:1};
  if (['plate','plates','ప్లేట్'].includes(u)) return {unit:'plate', factor:1};
  if (['cup','cups','చాయ్'].includes(u)) return {unit:'cup', factor:1};
  return {unit: u || 'piece', factor:1};
}

const PRICE_FIRST = /(?:rupees?\s*(?:ka|ki)?|rs\.?\s*(?:ka|ki)?|₹\s*|rupayala|rupaye\s*(?:ka|ki)|worth\s+|\b\d+(?:\.\d+)?\s*(?:ka|ki)\s+)/i;
const NUM = '(\\d+(?:\\.\\d+)?)';
const NUMBER_WORD = '(paav|pav|pavu|pauna|muppaavu|muppavu|aadha|adha|ara|ardha|sava|sawa|dedh|dedha|okatinara|dhai|rendunnara|naalugu|nalugu|aidu|paanch|charu|char|teen|tin|do|ek|one|two|\\d+(?:\\.\\d+)?)';
const UNIT = '(kg|kilos?|kilola|kilolu|kilograms?|g|gm|grams?|l|ltr|liters?|litres?|ml|milliliters?|dozen|doz|pieces?|pcs?|pc|plates?|cups?)';

function findProduct(text, catalog) {
  const normalized = text.toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g,' ').trim();
  const list = [...catalog].sort((a,b) => Math.max(b.name.length,...(b.aliases||[]).map(x=>x.length))-Math.max(a.name.length,...(a.aliases||[]).map(x=>x.length)));
  for (const product of list) {
    for (const alias of [product.name, ...(product.aliases||[])]) {
      const key = String(alias).toLowerCase().trim();
      if (key && (` ${normalized} `).includes(` ${key} `)) return product;
    }
  }
  return null;
}

export function parseLineItems(transcript, catalog, confidence = 1) {
  const text = String(transcript ?? '').toLowerCase().replace(/[;\n]+/g, ',');
  const segments = text.split(/,|\band\b|\s+(?=(?:and\s+)?(?:\d+(?:\.\d+)?|paav|pav|pavu|aadha|adha|ara|pauna|muppaavu|sava|dedh|dhai|rendunnara)\s)/i).map(s=>s.trim()).filter(Boolean);
  const output = [];
  for (const segment of segments) {
    const product = findProduct(segment, catalog);
    const pMatch = segment.match(/(?:₹\s*|(?:rupees?|rs\.?|rupayala|rupaye)\s*(?:ka|ki)?\s*)(\d+(?:\.\d+)?)(?:\s*(?:rupees?|rs\.?))?\s*(?:ka|ki|worth)?/i)
      || segment.match(/(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?)\s*(?:ka|ki|worth)?/i)
      || segment.match(/(?:worth)\s*(\d+(?:\.\d+)?)/i);
    const priceFirst = !!pMatch && (PRICE_FIRST.test(segment) || /\bworth\b/i.test(segment));
    const nMatch = segment.match(new RegExp(`\\b${NUMBER_WORD}\\s*${UNIT}?\\b`, 'i'));
    let quantity = nMatch ? normalizeSpokenNumber(nMatch[1]) : null;
    const rawUnit = nMatch?.[2] || '';
    const norm = normalizeUnit(rawUnit);
    if (quantity !== null) quantity = Math.round(quantity * norm.factor * 1000) / 1000;
    let unitPrice = Number(product?.price_per_unit || 0);
    let lineTotal;
    if (priceFirst) {
      lineTotal = Number(pMatch[1]);
      if (unitPrice > 0) quantity = Math.round((lineTotal / unitPrice) * 1000) / 1000;
      else if (quantity === null) quantity = 1;
    } else {
      if (quantity === null) quantity = 1;
      if (product && rawUnit) {
        const target = normalizeUnit(product.base_unit);
        if (norm.unit !== target.unit && !(norm.unit === 'piece' && target.unit === 'piece')) {
          // Base unit is authoritative; conversions above still apply (g -> kg, ml -> liter).
        }
      }
      lineTotal = Math.round(quantity * unitPrice * 100) / 100;
    }
    const needsReview = !product || Number(confidence) < .75;
    output.push({
      id: crypto.randomUUID?.() || `local-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      product_id: product?.id || null,
      product_name: product?.name || (segment.match(/[a-z\u0c00-\u0c7f\u0900-\u097f]+/i)?.[0] || 'Unknown item'),
      spoken_text: segment,
      pricing_mode: priceFirst ? 'PRICE_FIRST' : 'QUANTITY',
      quantity: quantity ?? 1,
      unit: product?.base_unit || norm.unit,
      unit_price: unitPrice,
      line_total: Number(lineTotal.toFixed(2)),
      confidence_score: Number(confidence),
      needs_review: needsReview
    });
  }
  return output;
}

export function parseCommand(text) {
  const s = String(text).toLowerCase();
  if (/\b(remove|delete|take off)\b/.test(s)) return {type:'remove', item:s.replace(/.*?\b(?:remove|delete|take off)\s+/, '').trim()};
  if (/\b(change|make|update)\b/.test(s)) return {type:'change', text:s};
  if (/upi\s+(?:vachindi|received)|upi mila|upi received/.test(s)) return {type:'paid', method:'UPI'};
  if (/cash\s+(?:mila|received)|cash mila/.test(s)) return {type:'paid', method:'CASH'};
  if (/eeroju mottam|aaj ka total|daily closing|today total/.test(s)) return {type:'closing'};
  return {type:'items'};
}
