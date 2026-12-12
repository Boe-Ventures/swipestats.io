import { countries, continents } from "countries-list";

type CountryCode = keyof typeof countries;

function isCountryCode(code: string): code is CountryCode {
  return Object.hasOwn(countries, code);
}

/**
 * Get continent name from ISO-2 country code
 * Uses countries-list package for accurate mapping
 */
export function getContinentFromCountry(
  countryCode: string | undefined | null,
): string | null {
  if (!countryCode) return null;

  const upperCode = countryCode.toUpperCase();
  if (!isCountryCode(upperCode)) return null;
  const country = countries[upperCode];

  if (!country.continent) return null;

  // continents object maps codes to names: { EU: 'Europe', AS: 'Asia', ... }
  return continents[country.continent] || null;
}

/**
 * Get all continents for dropdown
 */
export function getAllContinents(): Array<{ value: string; label: string }> {
  return Object.values(continents)
    .sort()
    .map((name) => ({ value: name, label: name }));
}
