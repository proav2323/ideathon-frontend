// Static options used by the UI. Live data comes from the backend API.

// Crop ids must match the backend list:
// maize, paddy, potato, rice, sugarcane, tomato, wheat.
export const CROPS = [
  { id: 'wheat', name: { en: 'Wheat', hi: 'गेहूँ', pa: 'ਕਣਕ', do: 'गेहूं' } },
  { id: 'paddy', name: { en: 'Paddy', hi: 'धान', pa: 'ਝੋਨਾ', do: 'झोना' } },
  { id: 'rice', name: { en: 'Rice', hi: 'चावल', pa: 'ਚੌਲ', do: 'चावल' } },
  { id: 'maize', name: { en: 'Maize', hi: 'मक्का', pa: 'ਮੱਕੀ', do: 'मक्की' } },
  { id: 'potato', name: { en: 'Potato', hi: 'आलू', pa: 'ਆਲੂ', do: 'आलू' } },
  { id: 'tomato', name: { en: 'Tomato', hi: 'टमाटर', pa: 'ਟਮਾਟਰ', do: 'टमाटर' } },
  { id: 'sugarcane', name: { en: 'Sugarcane', hi: 'गन्ना', pa: 'ਗੰਨਾ', do: 'गन्ना' } },
];

export const CROP_NAME = (id, lang = 'en') => {
  const c = CROPS.find((x) => x.id === String(id).toLowerCase());
  if (c) return c.name[lang] || c.name.en;
  if (!id) return '';
  const s = String(id);
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const VILLAGES = [
  { id: 'chandigarh', name: 'Sector 26, Chandigarh', region: 'Chandigarh', lat: 30.7287, lng: 76.7875 },
  { id: 'manimajra', name: 'Manimajra', region: 'Chandigarh', lat: 30.7185, lng: 76.8405 },
  { id: 'nayagaon', name: 'Nayagaon', region: 'Punjab', lat: 30.7472, lng: 76.7938 },
  { id: 'mullanpur', name: 'Mullanpur', region: 'Punjab', lat: 30.782, lng: 76.742 },
  { id: 'kharar', name: 'Kharar', region: 'Punjab', lat: 30.746, lng: 76.647 },
  { id: 'mohali', name: 'Mohali (SAS Nagar)', region: 'Punjab', lat: 30.7046, lng: 76.7179 },
  { id: 'zirakpur', name: 'Zirakpur', region: 'Punjab', lat: 30.6425, lng: 76.8173 },
  { id: 'dera_bassi', name: 'Dera Bassi', region: 'Punjab', lat: 30.5875, lng: 76.842 },
  { id: 'banur', name: 'Banur', region: 'Punjab', lat: 30.555, lng: 76.72 },
  { id: 'lalru', name: 'Lalru', region: 'Punjab', lat: 30.489, lng: 76.8 },
  { id: 'panchkula', name: 'Panchkula', region: 'Haryana', lat: 30.6942, lng: 76.8606 },
  { id: 'pinjore', name: 'Pinjore', region: 'Haryana', lat: 30.796, lng: 76.917 },
  { id: 'nagri_parole', name: 'Nagri Parole, Kathua', region: 'Jammu & Kashmir', lat: 32.46, lng: 75.545 },
  { id: 'barnoti', name: 'Barnoti, Kathua', region: 'Jammu & Kashmir', lat: 32.495, lng: 75.52 },
  { id: 'hiranagar', name: 'Hiranagar, Kathua', region: 'Jammu & Kashmir', lat: 32.45, lng: 75.27 },
  { id: 'lakhanpur', name: 'Lakhanpur, Kathua', region: 'Jammu & Kashmir', lat: 32.44, lng: 75.66 },
  { id: 'kathua', name: 'Kathua City', region: 'Jammu & Kashmir', lat: 32.489, lng: 75.523 },
  { id: 'marheen', name: 'Marheen, Kathua', region: 'Jammu & Kashmir', lat: 32.43, lng: 75.39 },
];

export const DEFAULT_LOCATION = { lat: 30.7352, lng: 76.7889, name: 'Chandigarh' };

export function villageByName(name) {
  if (!name) return null;
  const n = String(name).toLowerCase().trim();
  return VILLAGES.find((v) => v.name.toLowerCase() === n || v.id === n || v.name.toLowerCase().startsWith(n)) || null;
}

export const SOILS = [
  { id: 'sandy', key: 'soil_sandy' },
  { id: 'loam', key: 'soil_loam' },
  { id: 'clay', key: 'soil_clay' },
];

// Buyer types must match the backend list:
// cattle_feed, paper_mill, packaging, mushroom_substrate, compost, biogas, biomass_power.
export const BUYER_TYPES = [
  { id: 'biogas', name: 'Biogas', icon: 'bolt' },
  { id: 'compost', name: 'Compost', icon: 'recycle' },
  { id: 'biomass_power', name: 'Biomass Power', icon: 'bolt' },
  { id: 'paper_mill', name: 'Paper Mill', icon: 'doc' },
  { id: 'packaging', name: 'Packaging', icon: 'doc' },
  { id: 'mushroom_substrate', name: 'Mushroom Substrate', icon: 'leaf' },
  { id: 'cattle_feed', name: 'Cattle Feed', icon: 'leaf' },
  { id: 'any', name: 'Any', icon: 'leaf' },
];

export const buyerTypeLabel = (t) => {
  if (!t) return 'Buyer';
  const s = String(t).replace(/_/g, ' ').trim();
  const map = {
    biogas: 'Biogas', compost: 'Compost', paper: 'Paper Mill', paper_mill: 'Paper Mill', papermill: 'Paper Mill',
    packaging: 'Packaging', biomass_power: 'Biomass Power', biomass: 'Biomass Power',
    mushroom: 'Mushroom Substrate', mushroom_substrate: 'Mushroom Substrate',
    cattle_feed: 'Cattle Feed', feed: 'Cattle Feed', market: 'Market', any: 'Any',
  };
  return map[s.toLowerCase()] || s.charAt(0).toUpperCase() + s.slice(1);
};

export const ADVISORY_TEMPLATES = [
  { id: 't1', crop: 'wheat', issue: 'Yellow Rust', severity: 'high', title: 'Yellow rust warning' },
  { id: 't2', crop: 'potato', issue: 'Late Blight', severity: 'high', title: 'Late blight warning' },
  { id: 't3', crop: 'wheat', issue: 'Parthenium', severity: 'medium', title: 'Parthenium alert' },
  { id: 't4', crop: 'rice', issue: 'Residue burning', severity: 'medium', title: 'Do not burn residue' },
];
