// Mapping from ISO-3166-1 numeric codes (used in Natural Earth / world-atlas) to ISO3, ISO2, and Continent
export interface CountryMeta {
  iso3: string;
  iso2: string;
  continent: string;
}

export const ISO_NUMERIC_MAP: Record<string, CountryMeta> = {
  '004': { iso3: 'AFG', iso2: 'AF', continent: 'Asia' },
  '008': { iso3: 'ALB', iso2: 'AL', continent: 'Europe' },
  '012': { iso3: 'DZA', iso2: 'DZ', continent: 'Africa' },
  '024': { iso3: 'AGO', iso2: 'AO', continent: 'Africa' },
  '032': { iso3: 'ARG', iso2: 'AR', continent: 'South America' },
  '036': { iso3: 'AUS', iso2: 'AU', continent: 'Oceania' },
  '040': { iso3: 'AUT', iso2: 'AT', continent: 'Europe' },
  '050': { iso3: 'BGD', iso2: 'BD', continent: 'Asia' },
  '056': { iso3: 'BEL', iso2: 'BE', continent: 'Europe' },
  '064': { iso3: 'BTN', iso2: 'BT', continent: 'Asia' },
  '068': { iso3: 'BOL', iso2: 'BO', continent: 'South America' },
  '070': { iso3: 'BIH', iso2: 'BA', continent: 'Europe' },
  '072': { iso3: 'BWA', iso2: 'BW', continent: 'Africa' },
  '076': { iso3: 'BRA', iso2: 'BR', continent: 'South America' },
  '100': { iso3: 'BGR', iso2: 'BG', continent: 'Europe' },
  '104': { iso3: 'MMR', iso2: 'MM', continent: 'Southeast Asia' },
  '116': { iso3: 'KHM', iso2: 'KH', continent: 'Southeast Asia' },
  '120': { iso3: 'CMR', iso2: 'CM', continent: 'Africa' },
  '124': { iso3: 'CAN', iso2: 'CA', continent: 'North America' },
  '144': { iso3: 'LKA', iso2: 'LK', continent: 'Asia' },
  '152': { iso3: 'CHL', iso2: 'CL', continent: 'South America' },
  '156': { iso3: 'CHN', iso2: 'CN', continent: 'Asia' },
  '158': { iso3: 'TWN', iso2: 'TW', continent: 'Asia' },
  '170': { iso3: 'COL', iso2: 'CO', continent: 'South America' },
  '180': { iso3: 'COD', iso2: 'CD', continent: 'Africa' },
  '188': { iso3: 'CRI', iso2: 'CR', continent: 'North America' },
  '191': { iso3: 'HRV', iso2: 'HR', continent: 'Europe' },
  '192': { iso3: 'CUB', iso2: 'CU', continent: 'North America' },
  '203': { iso3: 'CZE', iso2: 'CZ', continent: 'Europe' },
  '208': { iso3: 'DNK', iso2: 'DK', continent: 'Europe' },
  '214': { iso3: 'DOM', iso2: 'DO', continent: 'North America' },
  '218': { iso3: 'ECU', iso2: 'EC', continent: 'South America' },
  '231': { iso3: 'ETH', iso2: 'ET', continent: 'Africa' },
  '242': { iso3: 'FJI', iso2: 'FJ', continent: 'Oceania' },
  '246': { iso3: 'FIN', iso2: 'FI', continent: 'Europe' },
  '250': { iso3: 'FRA', iso2: 'FR', continent: 'Europe' },
  '276': { iso3: 'DEU', iso2: 'DE', continent: 'Europe' },
  '288': { iso3: 'GHA', iso2: 'GH', continent: 'Africa' },
  '300': { iso3: 'GRC', iso2: 'GR', continent: 'Europe' },
  '304': { iso3: 'GRL', iso2: 'GL', continent: 'North America' },
  '320': { iso3: 'GTM', iso2: 'GT', continent: 'North America' },
  '332': { iso3: 'HTI', iso2: 'HT', continent: 'North America' },
  '340': { iso3: 'HND', iso2: 'HN', continent: 'North America' },
  '348': { iso3: 'HUN', iso2: 'HU', continent: 'Europe' },
  '352': { iso3: 'ISL', iso2: 'IS', continent: 'Europe' },
  '356': { iso3: 'IND', iso2: 'IN', continent: 'Asia' },
  '360': { iso3: 'IDN', iso2: 'ID', continent: 'Southeast Asia' },
  '364': { iso3: 'IRN', iso2: 'IR', continent: 'Asia' },
  '368': { iso3: 'IRQ', iso2: 'IQ', continent: 'Asia' },
  '372': { iso3: 'IRL', iso2: 'IE', continent: 'Europe' },
  '376': { iso3: 'ISR', iso2: 'IL', continent: 'Asia' },
  '380': { iso3: 'ITA', iso2: 'IT', continent: 'Europe' },
  '384': { iso3: 'CIV', iso2: 'CI', continent: 'Africa' },
  '388': { iso3: 'JAM', iso2: 'JM', continent: 'North America' },
  '392': { iso3: 'JPN', iso2: 'JP', continent: 'Asia' },
  '398': { iso3: 'KAZ', iso2: 'KZ', continent: 'Asia' },
  '400': { iso3: 'JOR', iso2: 'JO', continent: 'Asia' },
  '404': { iso3: 'KEN', iso2: 'KE', continent: 'Africa' },
  '408': { iso3: 'PRK', iso2: 'KP', continent: 'Asia' },
  '410': { iso3: 'KOR', iso2: 'KR', continent: 'Asia' },
  '414': { iso3: 'KWT', iso2: 'KW', continent: 'Asia' },
  '418': { iso3: 'LAO', iso2: 'LA', continent: 'Southeast Asia' },
  '422': { iso3: 'LBN', iso2: 'LB', continent: 'Asia' },
  '434': { iso3: 'LBY', iso2: 'LY', continent: 'Africa' },
  '450': { iso3: 'MDG', iso2: 'MG', continent: 'Africa' },
  '458': { iso3: 'MYS', iso2: 'MY', continent: 'Southeast Asia' },
  '484': { iso3: 'MEX', iso2: 'MX', continent: 'North America' },
  '496': { iso3: 'MNG', iso2: 'MN', continent: 'Asia' },
  '504': { iso3: 'MAR', iso2: 'MA', continent: 'Africa' },
  '508': { iso3: 'MOZ', iso2: 'MZ', continent: 'Africa' },
  '512': { iso3: 'OMN', iso2: 'OM', continent: 'Asia' },
  '516': { iso3: 'NAM', iso2: 'NA', continent: 'Africa' },
  '524': { iso3: 'NPL', iso2: 'NP', continent: 'Asia' },
  '528': { iso3: 'NLD', iso2: 'NL', continent: 'Europe' },
  '554': { iso3: 'NZL', iso2: 'NZ', continent: 'Oceania' },
  '558': { iso3: 'NIC', iso2: 'NI', continent: 'North America' },
  '562': { iso3: 'NER', iso2: 'NE', continent: 'Africa' },
  '566': { iso3: 'NGA', iso2: 'NG', continent: 'Africa' },
  '578': { iso3: 'NOR', iso2: 'NO', continent: 'Europe' },
  '586': { iso3: 'PAK', iso2: 'PK', continent: 'Asia' },
  '591': { iso3: 'PAN', iso2: 'PA', continent: 'North America' },
  '598': { iso3: 'PNG', iso2: 'PG', continent: 'Oceania' },
  '600': { iso3: 'PRY', iso2: 'PY', continent: 'South America' },
  '604': { iso3: 'PER', iso2: 'PE', continent: 'South America' },
  '608': { iso3: 'PHL', iso2: 'PH', continent: 'Southeast Asia' },
  '616': { iso3: 'POL', iso2: 'PL', continent: 'Europe' },
  '620': { iso3: 'PRT', iso2: 'PT', continent: 'Europe' },
  '642': { iso3: 'ROU', iso2: 'RO', continent: 'Europe' },
  '643': { iso3: 'RUS', iso2: 'RU', continent: 'Europe' },
  '682': { iso3: 'SAU', iso2: 'SA', continent: 'Asia' },
  '686': { iso3: 'SEN', iso2: 'SN', continent: 'Africa' },
  '688': { iso3: 'SRB', iso2: 'RS', continent: 'Europe' },
  '694': { iso3: 'SLE', iso2: 'SL', continent: 'Africa' },
  '702': { iso3: 'SGP', iso2: 'SG', continent: 'Southeast Asia' },
  '703': { iso3: 'SVK', iso2: 'SK', continent: 'Europe' },
  '704': { iso3: 'VNM', iso2: 'VN', continent: 'Southeast Asia' },
  '706': { iso3: 'SOM', iso2: 'SO', continent: 'Africa' },
  '710': { iso3: 'ZAF', iso2: 'ZA', continent: 'Africa' },
  '716': { iso3: 'ZWE', iso2: 'ZW', continent: 'Africa' },
  '724': { iso3: 'ESP', iso2: 'ES', continent: 'Europe' },
  '729': { iso3: 'SDN', iso2: 'SD', continent: 'Africa' },
  '752': { iso3: 'SWE', iso2: 'SE', continent: 'Europe' },
  '756': { iso3: 'CHE', iso2: 'CH', continent: 'Europe' },
  '760': { iso3: 'SYR', iso2: 'SY', continent: 'Asia' },
  '764': { iso3: 'THA', iso2: 'TH', continent: 'Southeast Asia' },
  '784': { iso3: 'ARE', iso2: 'AE', continent: 'Asia' },
  '788': { iso3: 'TUN', iso2: 'TN', continent: 'Africa' },
  '792': { iso3: 'TUR', iso2: 'TR', continent: 'Asia' },
  '800': { iso3: 'UGA', iso2: 'UG', continent: 'Africa' },
  '804': { iso3: 'UKR', iso2: 'UA', continent: 'Europe' },
  '818': { iso3: 'EGY', iso2: 'EG', continent: 'Africa' },
  '826': { iso3: 'GBR', iso2: 'GB', continent: 'Europe' },
  '834': { iso3: 'TZA', iso2: 'TZ', continent: 'Africa' },
  '840': { iso3: 'USA', iso2: 'US', continent: 'North America' },
  '858': { iso3: 'URY', iso2: 'UY', continent: 'South America' },
  '860': { iso3: 'UZB', iso2: 'UZ', continent: 'Asia' },
  '862': { iso3: 'VEN', iso2: 'VE', continent: 'South America' },
  '887': { iso3: 'YEM', iso2: 'YE', continent: 'Asia' },
  '894': { iso3: 'ZMB', iso2: 'ZM', continent: 'Africa' },
};

export const CONTINENT_VIEWPORTS: Record<string, { center: [number, number]; zoom: number }> = {
  World: { center: [15, 20], zoom: 1.55 },
  Asia: { center: [92, 34], zoom: 2.8 },
  'Southeast Asia': { center: [110, 8], zoom: 3.8 },
  Europe: { center: [14, 51], zoom: 3.5 },
  'North America': { center: [-98, 41], zoom: 2.7 },
  'South America': { center: [-60, -16], zoom: 2.8 },
  Africa: { center: [20, 3], zoom: 2.8 },
  Oceania: { center: [138, -24], zoom: 3.4 },
};

export const MAJOR_OCEANS_GEOJSON = {
  type: 'FeatureCollection' as const,
  features: [
    { type: 'Feature' as const, properties: { name: 'NORTH PACIFIC OCEAN' }, geometry: { type: 'Point' as const, coordinates: [-155, 26] } },
    { type: 'Feature' as const, properties: { name: 'SOUTH PACIFIC OCEAN' }, geometry: { type: 'Point' as const, coordinates: [-125, -24] } },
    { type: 'Feature' as const, properties: { name: 'NORTH ATLANTIC OCEAN' }, geometry: { type: 'Point' as const, coordinates: [-42, 32] } },
    { type: 'Feature' as const, properties: { name: 'SOUTH ATLANTIC OCEAN' }, geometry: { type: 'Point' as const, coordinates: [-16, -24] } },
    { type: 'Feature' as const, properties: { name: 'INDIAN OCEAN' }, geometry: { type: 'Point' as const, coordinates: [76, -18] } },
    { type: 'Feature' as const, properties: { name: 'BAY OF BENGAL' }, geometry: { type: 'Point' as const, coordinates: [88, 14] } },
    { type: 'Feature' as const, properties: { name: 'ARABIAN SEA' }, geometry: { type: 'Point' as const, coordinates: [64, 15] } },
    { type: 'Feature' as const, properties: { name: 'ARCTIC OCEAN' }, geometry: { type: 'Point' as const, coordinates: [0, 78] } },
    { type: 'Feature' as const, properties: { name: 'SOUTHERN OCEAN' }, geometry: { type: 'Point' as const, coordinates: [40, -62] } },
  ],
};

export const MAJOR_REFERENCE_CITIES = [
  { name: 'Chennai', country: 'India', country_iso3: 'IND', continent: 'Asia', latitude: 13.0827, longitude: 80.2707, admin1: 'Tamil Nadu', admin2: 'Chennai' },
  { name: 'Mumbai', country: 'India', country_iso3: 'IND', continent: 'Asia', latitude: 19.076, longitude: 72.8777, admin1: 'Maharashtra', admin2: 'Mumbai' },
  { name: 'New Delhi', country: 'India', country_iso3: 'IND', continent: 'Asia', latitude: 28.6139, longitude: 77.209, admin1: 'Delhi', admin2: 'New Delhi' },
  { name: 'Bengaluru', country: 'India', country_iso3: 'IND', continent: 'Asia', latitude: 12.9716, longitude: 77.5946, admin1: 'Karnataka', admin2: 'Bengaluru Urban' },
  { name: 'Tokyo', country: 'Japan', country_iso3: 'JPN', continent: 'Asia', latitude: 35.6762, longitude: 139.6503, admin1: 'Tokyo' },
  { name: 'London', country: 'United Kingdom', country_iso3: 'GBR', continent: 'Europe', latitude: 51.5074, longitude: -0.1278, admin1: 'England' },
  { name: 'New York', country: 'United States', country_iso3: 'USA', continent: 'North America', latitude: 40.7128, longitude: -74.006, admin1: 'New York' },
  { name: 'Singapore', country: 'Singapore', country_iso3: 'SGP', continent: 'Southeast Asia', latitude: 1.3521, longitude: 103.8198 },
  { name: 'Sydney', country: 'Australia', country_iso3: 'AUS', continent: 'Oceania', latitude: -33.8688, longitude: 151.2093, admin1: 'New South Wales' },
  { name: 'Cairo', country: 'Egypt', country_iso3: 'EGY', continent: 'Africa', latitude: 30.0444, longitude: 31.2357, admin1: 'Cairo' },
  { name: 'Sao Paulo', country: 'Brazil', country_iso3: 'BRA', continent: 'South America', latitude: -23.5505, longitude: -46.6333, admin1: 'Sao Paulo' },
  { name: 'Manila', country: 'Philippines', country_iso3: 'PHL', continent: 'Southeast Asia', latitude: 14.5995, longitude: 120.9842, admin1: 'Metro Manila' },
];

export function computeFeatureBBox(geometry: any): [number, number, number, number] | null {
  if (!geometry || !geometry.coordinates) return null;
  let minLon = 180, minLat = 90, maxLon = -180, maxLat = -90;
  const walk = (coords: any) => {
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const [lon, lat] = coords;
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    } else if (Array.isArray(coords)) {
      coords.forEach(walk);
    }
  };
  walk(geometry.coordinates);
  if (minLon > maxLon) return null;
  return [minLon, minLat, maxLon, maxLat];
}

export function computeFeatureCenter(geometry: any): [number, number] {
  const bbox = computeFeatureBBox(geometry);
  if (!bbox) return [0, 20];
  return [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
}
