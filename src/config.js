// Presentation choices only: labels, orders, colours, sizes. Never written back to data.
// A topic or job value in the data without an entry here fails validation on purpose (BUILD_SPEC 4.3).

/** Topics in list order (dropdowns, matrix columns), with short labels. */
export const TOPICS = Object.freeze([
  { value: "Incident response and management", short: "Incident response" },
  { value: "Critical infrastructure", short: "Critical infra." },
  { value: "Stability and security", short: "Stability & security" },
  { value: "Supply chain security", short: "Supply chain" },
  { value: "Cybercrime and terrorism", short: "Cybercrime" },
  { value: "Vulnerability disclosure", short: "Vuln. disclosure" },
  { value: "Human rights and privacy", short: "Human rights" },
]);

/** Desktop masonry columns for the topic grid (wireframe). Fallback: link count descending. */
export const TOPIC_LAYOUT = Object.freeze([
  ["Incident response and management", "Human rights and privacy"],
  ["Stability and security", "Critical infrastructure"],
  [
    "Cybercrime and terrorism",
    "Vulnerability disclosure",
    "Supply chain security",
  ],
]);

/**
 * Job categories in list order, with short labels: the 7 categories of the v2 data (Human rights actor added
 * in data_v2-2, last, like its topic), then “Not specified”. Tiles, dropdown and matrix show only the values
 * the data has, so “Not specified” appears only while at least one link has an empty primary job.
 */
export const JOBS = Object.freeze([
  { value: "Incident manager", short: "Incident manager" },
  { value: "Threat analyst", short: "Threat analyst" },
  { value: "Critical infrastructure actor", short: "Crit. infra. actor" },
  { value: "Diplomat", short: "Diplomat" },
  { value: "Military", short: "Military" },
  { value: "Criminal justice", short: "Criminal justice" },
  { value: "Human rights actor", short: "Human rights actor" },
  { value: "Not specified", short: "Not specified" },
]);

/**
 * Shown for a link whose primary job is empty (owner, 2026-12-05: a display rule; the data keeps the cell
 * empty). Applied in buildModel(). Also accepted as a literal value, which the v1 data uses.
 * Shown as a lighter (dashed) tile with an explanatory note, only when the data has such a link.
 */
export const JOB_NOT_SPECIFIED = "Not specified";

/** Entity types; also the dot order inside a norm group (BUILD_SPEC 5.4). */
export const TYPES = Object.freeze([
  "Legislation",
  "Policies",
  "Institutions",
  "Partnerships",
]);

/**
 * Institutions (links.csv institution_primary / institution_secondary) in tile and dropdown order
 * (alphabetical by short label, case ignored), with short labels and full names. Every value here gets a tile
 * and a dropdown entry, the European Commission included (owner, 2026-12-12, superseding 2026-12-06). The
 * Council of the EU, the European Parliament and the Court of Justice of the EU are not institution values; a
 * note explains why (INSTRUCTIONS v2). A value in the data without an entry here fails validation.
 */
export const INSTITUTIONS = Object.freeze([
  {
    value: "CERT-EU",
    short: "CERT-EU",
    name: "Cybersecurity Service for the Union institutions, bodies, offices and agencies (CERT-EU)",
  },
  {
    value: "European Commission",
    short: "Commission",
    name: "European Commission",
  },
  { value: "EDA", short: "EDA", name: "European Defence Agency (EDA)" },
  {
    value: "EDPS",
    short: "EDPS",
    name: "European Data Protection Supervisor (EDPS)",
  },
  {
    value: "EEAS",
    short: "EEAS",
    name: "European External Action Service (EEAS)",
  },
  {
    value: "ENISA",
    short: "ENISA",
    name: "European Union Agency for Cybersecurity (ENISA)",
  },
  {
    value: "eu-LISA",
    short: "eu-LISA",
    name: "European Union Agency for the Operational Management of Large-Scale IT Systems in the Area of Freedom, Security and Justice (eu-LISA)",
  },
  {
    value: "Eurojust",
    short: "Eurojust",
    name: "European Union Agency for Criminal Justice Cooperation (Eurojust)",
  },
  {
    value: "Europol",
    short: "Europol",
    name: "European Union Agency for Law Enforcement Cooperation (Europol)",
  },
]);

/** Footer link to the publisher. */
export const PUBLISHER_URL = "https://digilateral.eu";

/** Norm orientation values and their tags. DO = outlined, DON’T = filled Jet + dark top edge. */
export const ORIENTATIONS = Object.freeze({
  positive: { tag: "DO", label: "Do" },
  prohibitive: { tag: "DON’T", label: "Don’t" },
});

export const COLORS = Object.freeze({
  jet: "#333333",
  electricBlue: "#0033FF",
  white: "#FFFFFF",
  sunglow: "#FFCC33",
  lightSeaGreen: "#03A6A6",
  red: "#F51B1B", // errors and warnings only, never data encoding
  paleBlue: "#B8C2FF", // `none` dot state; tune against the wireframes, verify 3:1 (BUILD_SPEC 10)
});

export const SIZES = Object.freeze({
  dotDesktop: 18,
  dotTablet: 13,
  dotGap: 4,
});

export const BREAKPOINTS = Object.freeze({ mobile: 720, tablet: 1100 });

/** “Draft for review” banner and “To confirm” boxes on the methodology tab. */
export const SHOW_DRAFT_MARKERS = false;

/**
 * Files in data/ offered on the methodology tab. check-data verifies each exists. `data`: only with that
 * generation of the data (v1 = no institution columns; v2 = the sheet pipeline, which publishes the
 * downloaded workbook unchanged as norms_tracker_data_v2.xlsx).
 */
export const DOWNLOADS = Object.freeze([
  {
    file: "norms_tracker_data_v2.xlsx",
    label: "Full dataset (xlsx)",
    data: "v2",
  },
  // {
  //   file: "norms_tracker_data_v1.xlsx",
  //   label: "Full dataset (xlsx)",
  //   data: "v1",
  // },
  // { file: "norms.csv", label: "Norms (CSV)" },
  // { file: "entities.csv", label: "Items (CSV)" },
  // { file: "links.csv", label: "Links (CSV)" },
  // { file: "CLEANING_LOG.md", label: "Cleaning log" },
  // { file: "clean_norms_data.R", label: "Cleaning script (R)" },
]);

/** Downloads for a data generation ('v1' | 'v2'). */
export const downloadsFor = (generation) =>
  DOWNLOADS.filter((d) => !d.data || d.data === generation);

/** Keys expected in data/meta.json; null renders as a visible placeholder. */
export const META_KEYS = Object.freeze([
  "version",
  "date",
  "source_report_version",
  "licence",
  "citation",
  "contact",
]);

export const SEARCH_DEBOUNCE_MS = 150;

/** Layouts (BUILD_SPEC 8): '1' = fixed topic blocks, '2' = adaptive. The default is left out of the URL. */
export const VIEWS = Object.freeze(["1", "2"]);
export const DEFAULT_VIEW = "2";

/** View 2: at or below this many visible links, each link is shown as a card (BUILD_SPEC 5.7). Tune by eye. */
export const CARD_THRESHOLD = 12;

/**
 * View 2 motion (BUILD_SPEC 11), in ms: leavers shrink and fade, stayers move, enterers and cards grow in.
 * Keep the total (enterDelay + enter) at about half a second. Reduced motion: no animation at all.
 */
export const MOTION = Object.freeze({
  leave: 160,
  moveDelay: 100,
  move: 300,
  enterDelay: 300,
  enter: 200,
  mobileFade: 150,
  easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", // homepage --ease-out (tokens.css)
});
