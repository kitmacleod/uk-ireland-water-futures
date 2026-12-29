/** Shapes of the data files in `site/data/` and of the values passed between modules. */

export type Year = 2035 | 2050;
export type YearKey = "2035" | "2050";
/** "baseline" means nothing more is done; "plan" means the water company's plan is delivered. */
export type Case = "baseline" | "plan";
export type View = "simple" | "detailed";
export type Nation = "England" | "Wales" | "Scotland" | "Northern Ireland" | "Ireland";

export interface Point {
  lat: number;
  lon: number;
}

/** A place someone can choose. Map clicks and old links have only a name and a position. */
export interface Place extends Point {
  name: string;
  nation?: Nation;
  /** County in Ireland; empty elsewhere. */
  county?: string;
  /** County or council area in Great Britain, where the place list gives one. */
  area?: string;
  population?: number;
  /** Supply zone id, or empty where there is no open zone boundary. */
  zone?: string;
  /** Another name people search for, such as "Gaillimh" for Galway. */
  also?: string;
}

/** A place from the index in `places.json`, where every field is filled in. */
export type IndexedPlace = Required<Place>;

/** One value for each plan year from 2025-26. `null` means the company gave no figure. */
export type Series = (number | null)[];
export type CompleteSeries = number[];

/** Million litres a day, except `pcc` (litres per person per day) and `population` (thousands). */
export interface CaseFigures {
  balance: CompleteSeries;
  supply: CompleteSeries;
  demand: CompleteSeries;
  headroom: CompleteSeries;
  leakage: CompleteSeries;
  pcc: CompleteSeries;
  population: CompleteSeries;
  household: CompleteSeries;
  nonhousehold: CompleteSeries;
  unbilled: CompleteSeries;
  operational: CompleteSeries;
  /** Published for the baseline case only. */
  climate?: Series;
  abstraction?: Series;
  environment?: Series;
  drought?: Series;
}

export interface Zone extends Record<Case, CaseFigures> {
  name: string;
  company: string;
}

/** 10th percentile, middle and 90th percentile of the model runs, as a percentage change. */
export interface Range {
  lo: number;
  mid: number;
  hi: number;
}
export type FlowMeasure = "q95" | "summer" | "winter" | "annual";
export type Season = "summer" | "winter";

export interface Gauge extends Point {
  /** National River Flow Archive station number. */
  id: number;
  river: string;
  name: string;
  /** Catchment area in square kilometres. */
  area: number;
  /** At least one of these. "canari" is the newer set and "eflag" the earlier one. */
  projections: Partial<Record<ProjectionId, Projection>>;
}
export type ProjectionId = "canari" | "eflag";

/** Changes at one gauge from one set of projections. */
export interface Projection {
  flow: Record<YearKey, Record<FlowMeasure, Range>>;
  rain: Record<YearKey, Record<Season, Range>>;
  /** Potential evaporation. */
  pet: Record<YearKey, Record<Season, Range>>;
  /** Middle projection from each river model. */
  models: Record<string, Record<YearKey, Record<FlowMeasure, number>>>;
}
/** A gauge as `rivers.json` and `canari.json` list it. */
export type GaugeRecord = Omit<Gauge, "projections"> & Projection;

export interface Borehole extends Point {
  /** Unique, and used to tell boreholes apart: the archive numbers in the source repeat. */
  name: string;
  aquifer: string;
  /** Nash-Sutcliffe efficiency of the level model against observations: 1 is a perfect match. */
  nse: number;
  /** Baseline difference between levels exceeded 10% and 90% of the time, in metres. */
  swing: number;
  /** Change in metres. "low" is the level exceeded 90% of the time. */
  level: Record<YearKey, Record<"low" | "average", Range>>;
}
export type RechargeMeasure = "autumn" | "winter" | "annual";
/** An area of rock that holds groundwater, placed at its centre. */
export interface GroundwaterBody extends Point {
  name: string;
  /** Area in square kilometres. */
  area: number;
  /** Baseline recharge in millimetres a year. */
  mm: number;
  recharge: Record<YearKey, Record<RechargeMeasure, Range>>;
}
export interface GroundwaterData {
  boreholes: Borehole[];
  bodies: GroundwaterBody[];
}

/** Lowest, mean and highest model run. */
export type Spread = [number, number, number];
export type ClimateMeasure = "rain_summer" | "rain_winter" | "temp_summer" | "temp_winter";
/** Each measure has one spread for each pathway, in the order of `ClimateData.pathways`. */
export type ClimateCell = Point & Record<YearKey, Record<ClimateMeasure, Spread[]>>;
export interface ClimateData {
  pathways: string[];
  cells: ClimateCell[];
}

export interface SummaryTable {
  columns: string[];
  rows: (string | number | null)[][];
}
export interface RegionSummary {
  name: string;
  provider: string;
  headline: string;
  /** The years its figures describe, in words, such as "2019 and 2044". */
  figure_years?: string;
  /** Headlines for single zones, matched by zone id or by town. */
  own?: { zones?: string[]; towns?: string[]; headline: string }[];
  note?: string;
  table?: SummaryTable;
  sources: string[];
}
export interface IrishZone {
  name: string;
  population: number;
  /** Shortfall in each of `StudyArea.years`, in million litres a day. */
  shortfall: number[];
}
export interface StudyArea {
  source: string;
  years: number[];
  zones: IrishZone[];
}
export interface RegionData {
  ireland_counties: Record<string, string[]>;
  regions: Record<string, RegionSummary>;
  nations: Record<Nation, { label: string; strengths: string[]; limits: string[] }>;
  ireland_climate: { text: string; sources: string[] };
  wexford_wicklow: StudyArea;
}

export interface Source {
  id: string;
  name: string;
  publisher: string;
  url: string;
  edition: string;
  licence: string;
}

export type Polygon = { type: "Polygon"; coordinates: number[][][] };
export type MultiPolygon = { type: "MultiPolygon"; coordinates: number[][][][] };
export interface AreaCollection<Properties> {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    properties: Properties;
    geometry: Polygon | MultiPolygon;
  }[];
}
export interface ZoneArea {
  id: string;
  name: string;
  company: string;
}
export interface LandArea {
  nation: Nation;
  /** The county in Ireland, otherwise the nation. */
  name: string;
}

export interface SiteData {
  england: { years: number[]; zones: Record<string, Zone> };
  zones: AreaCollection<ZoneArea>;
  land: AreaCollection<LandArea>;
  regions: RegionData;
  advice: Advice;
  gauges: Gauge[];
  groundwater: GroundwaterData;
  places: IndexedPlace[];
  sources: Record<string, Source>;
}

/** What is known about public water supply at a place. */
export type Supply = ZoneSupply | SummarySupply;
interface SupplyArea {
  nation: Nation;
  county: string;
}
/** A full forecast for the supply zone. */
export interface ZoneSupply extends SupplyArea {
  kind: "zone";
  zoneId: string;
  zone: Zone;
}
/** Published figures for a wider area. */
export interface SummarySupply extends SupplyArea {
  kind: "summary";
  zoneId: string | null;
  boundary: ZoneArea | null;
  regions: RegionSummary[];
}

export interface Balance {
  /** Supply minus need, as published. Negative means a shortfall. */
  value: number;
  supply: number;
  demand: number;
  headroom: number;
  /** Demand plus the safety margin. */
  need: number;
  /** The balance as a percentage of need. */
  percentOfNeed: number;
  /** Supply as a percentage of need. */
  percentMet: number;
}

export interface Driver {
  id: string;
  label: string;
  /** Effect on spare water in million litres a day, or `null` where no figure was published. */
  value: number | null;
}

/** What a plan adds in one year, and how much of it rests on people using less at home. */
export interface Reliance {
  items: Driver[];
  total: number;
  /** Extra saving at home, compared with nothing more being done. */
  home: number;
  /** Balance with the whole plan delivered. */
  planned: number;
  /** Balance with the plan delivered, apart from the extra savings at home. */
  withoutHome: number;
  /** Whether the zone has enough water with those savings but not without them. */
  dependsOnHome: boolean;
  /** Average litres a person a day in the plan, in its first year and in the chosen year. */
  litresNow: number;
  litresThen: number;
}

export interface Link {
  text: string;
  url: string;
}
/** Where to find a company's plan and advice on using less water, from `data/advice.yaml`. */
export interface Advice {
  companies: Record<string, { plan: Link }>;
  nations: Record<Nation, { save: Link[] }>;
  /** Extra explanation for single zones, by zone id. */
  zone_notes: Record<string, { text: string; link: Link }>;
}

export interface NearbyGauge {
  gauge: Gauge;
  km: number;
}

/** Everything the page remembers. The place, year and view are also kept in the link. */
export interface State {
  place: Place | null;
  year: Year;
  view: View;
  mapCase: Case;
  /** Station number picked from the list, or `null` for the nearest. */
  gaugeId: number | null;
  /** Borehole picked from the list, or `null` for the nearest. */
  boreholeName: string | null;
  /** Zone ids in the comparison table. */
  compare: string[];
}
