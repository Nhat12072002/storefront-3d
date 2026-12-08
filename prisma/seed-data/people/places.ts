/**
 * Towns, postal codes and street names for generated addresses, per country we ship to.
 *
 * Postal codes follow the formats checked by src/lib/validation/address.ts, and the region codes of the
 * United States, Canada and Australia are the ones src/config/regions.ts lists (they drive the tax
 * estimate). House numbers are generated, so no address points at a particular building.
 */
import type { ShippingCountryCode } from "@/config/store";

export type SeedPlace = {
  city: string;
  /** State, province or prefecture; null where addresses do not use one. */
  region: string | null;
  postalCodes: readonly string[];
  streets: readonly string[];
};

/**
 * How a street line is written: "12 Hudson Street", "Torstraße 12", or a Japanese block address such
 * as "1-12-5 Jingumae" (district block, building, unit).
 */
export type StreetNumberStyle = "number-first" | "number-last" | "block";

export type CountryAddressing = {
  numberStyle: StreetNumberStyle;
  places: readonly SeedPlace[];
};

export const ADDRESSING_BY_COUNTRY: Readonly<Record<ShippingCountryCode, CountryAddressing>> = {
  US: {
    numberStyle: "number-first",
    places: [
      { city: "Brooklyn", region: "NY", postalCodes: ["11201", "11215", "11222"], streets: ["Linden Street", "Prospect Place", "Bergen Street"] },
      { city: "Chicago", region: "IL", postalCodes: ["60614", "60622", "60647"], streets: ["North Damen Avenue", "West Armitage Avenue", "North Milwaukee Avenue"] },
      { city: "Austin", region: "TX", postalCodes: ["78702", "78704", "78751"], streets: ["South Congress Avenue", "East 11th Street", "Duval Street"] },
      { city: "Portland", region: "OR", postalCodes: ["97209", "97214", "97212"], streets: ["NW Glisan Street", "SE Belmont Street", "NE Alberta Street"] },
      { city: "San Francisco", region: "CA", postalCodes: ["94110", "94117", "94122"], streets: ["Valencia Street", "Haight Street", "Irving Street"] },
      { city: "Seattle", region: "WA", postalCodes: ["98102", "98107", "98122"], streets: ["Eastlake Avenue East", "NW Market Street", "East Union Street"] },
      { city: "Boston", region: "MA", postalCodes: ["02116", "02118", "02130"], streets: ["Newbury Street", "Tremont Street", "Centre Street"] },
      { city: "Denver", region: "CO", postalCodes: ["80205", "80218", "80211"], streets: ["Larimer Street", "East 13th Avenue", "Tejon Street"] },
    ],
  },
  CA: {
    numberStyle: "number-first",
    places: [
      { city: "Toronto", region: "ON", postalCodes: ["M5V 2T6", "M6J 1J5", "M4M 2S1"], streets: ["Queen Street West", "Ossington Avenue", "Logan Avenue"] },
      { city: "Montréal", region: "QC", postalCodes: ["H2T 1S6", "H2J 2L1"], streets: ["Rue Saint-Viateur Ouest", "Avenue du Mont-Royal Est"] },
      { city: "Vancouver", region: "BC", postalCodes: ["V6B 1A1", "V5T 3C2"], streets: ["Hamilton Street", "Main Street"] },
      { city: "Calgary", region: "AB", postalCodes: ["T2R 0B4", "T2S 0J2"], streets: ["17 Avenue SW", "4 Street SW"] },
    ],
  },
  GB: {
    numberStyle: "number-first",
    places: [
      { city: "London", region: null, postalCodes: ["E8 3RL", "N1 9GU", "SE15 4QL"], streets: ["Mare Street", "Upper Street", "Rye Lane"] },
      { city: "Manchester", region: null, postalCodes: ["M4 1HN", "M20 2RN"], streets: ["Oldham Street", "Burton Road"] },
      { city: "Bristol", region: null, postalCodes: ["BS1 5TR", "BS6 5QA"], streets: ["King Street", "Gloucester Road"] },
      { city: "Edinburgh", region: null, postalCodes: ["EH6 6AD", "EH9 1PL"], streets: ["Leith Walk", "Marchmont Road"] },
    ],
  },
  DE: {
    numberStyle: "number-last",
    places: [
      { city: "Berlin", region: null, postalCodes: ["10115", "10437", "10999"], streets: ["Torstraße", "Kastanienallee", "Oranienstraße"] },
      { city: "Hamburg", region: null, postalCodes: ["20357", "22767"], streets: ["Schanzenstraße", "Ottenser Hauptstraße"] },
      { city: "München", region: null, postalCodes: ["80331", "80469"], streets: ["Sendlinger Straße", "Klenzestraße"] },
      { city: "Stuttgart", region: null, postalCodes: ["70173", "70178"], streets: ["Eberhardstraße", "Tübinger Straße"] },
    ],
  },
  FR: {
    numberStyle: "number-first",
    places: [
      { city: "Paris", region: null, postalCodes: ["75003", "75011", "75018"], streets: ["rue de Bretagne", "rue Oberkampf", "rue des Abbesses"] },
      { city: "Lyon", region: null, postalCodes: ["69001", "69004"], streets: ["rue de la République", "boulevard de la Croix-Rousse"] },
      { city: "Bordeaux", region: null, postalCodes: ["33000", "33800"], streets: ["cours Victor Hugo", "rue Bouquière"] },
    ],
  },
  NL: {
    numberStyle: "number-last",
    places: [
      { city: "Amsterdam", region: null, postalCodes: ["1015 CJ", "1072 AB", "1094 KS"], streets: ["Prinsengracht", "Ferdinand Bolstraat", "Javastraat"] },
      { city: "Rotterdam", region: null, postalCodes: ["3011 BH", "3014 GR"], streets: ["Witte de Withstraat", "Nieuwe Binnenweg"] },
      { city: "Utrecht", region: null, postalCodes: ["3512 JE", "3581 KG"], streets: ["Oudegracht", "Nachtegaalstraat"] },
    ],
  },
  DK: {
    numberStyle: "number-last",
    places: [
      { city: "København", region: null, postalCodes: ["1150", "2200", "2100"], streets: ["Jægersborggade", "Østerbrogade", "Istedgade"] },
      { city: "Aarhus", region: null, postalCodes: ["8000"], streets: ["Mejlgade", "Jægergårdsgade"] },
      { city: "Odense", region: null, postalCodes: ["5000"], streets: ["Overgade", "Vestergade"] },
    ],
  },
  SE: {
    numberStyle: "number-last",
    places: [
      { city: "Stockholm", region: null, postalCodes: ["113 51", "116 46", "118 50"], streets: ["Odengatan", "Götgatan", "Hornsgatan"] },
      { city: "Göteborg", region: null, postalCodes: ["411 23", "413 04"], streets: ["Linnégatan", "Andra Långgatan"] },
      { city: "Malmö", region: null, postalCodes: ["211 22", "214 21"], streets: ["Davidshallsgatan", "Möllevångsgatan"] },
    ],
  },
  AU: {
    numberStyle: "number-first",
    places: [
      { city: "Sydney", region: "NSW", postalCodes: ["2010", "2037", "2021"], streets: ["Crown Street", "Glebe Point Road", "Oxford Street"] },
      { city: "Melbourne", region: "VIC", postalCodes: ["3065", "3121", "3181"], streets: ["Smith Street", "Swan Street", "Chapel Street"] },
      { city: "Brisbane", region: "QLD", postalCodes: ["4005", "4101"], streets: ["James Street", "Boundary Street"] },
      { city: "Perth", region: "WA", postalCodes: ["6000", "6050"], streets: ["Hay Street", "Beaufort Street"] },
    ],
  },
  JP: {
    numberStyle: "block",
    places: [
      { city: "Shibuya-ku", region: "Tokyo", postalCodes: ["150-0001", "151-0063"], streets: ["Jingumae", "Tomigaya"] },
      { city: "Kita-ku", region: "Osaka", postalCodes: ["530-0001", "530-0012"], streets: ["Umeda", "Shibata"] },
      { city: "Nakagyo-ku", region: "Kyoto", postalCodes: ["604-8005", "604-8152"], streets: ["Kawaramachi", "Karasuma"] },
    ],
  },
  SG: {
    numberStyle: "number-first",
    places: [
      { city: "Singapore", region: null, postalCodes: ["238823", "168730", "427630"], streets: ["Orchard Road", "Tiong Bahru Road", "Joo Chiat Road"] },
    ],
  },
  VN: {
    numberStyle: "number-first",
    places: [
      { city: "Hanoi", region: null, postalCodes: ["100000"], streets: ["Phố Huế", "Hàng Bông", "Thụy Khuê"] },
      { city: "Ho Chi Minh City", region: null, postalCodes: ["700000"], streets: ["Nguyễn Huệ", "Lê Lợi", "Pasteur"] },
    ],
  },
};
