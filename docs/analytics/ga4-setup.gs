/**
 * Oburpedia: GA4 setup for the app's analytics events (safe to run again; it only adds what's missing).
 *
 * 1. https://script.google.com → New project → paste this file over the default code.
 * 2. Left panel: Services (+) → "Google Analytics Admin API" → Add.
 * 3. Run `setup` (choose it in the function list, then Run) and allow access when asked.
 * 4. View → Logs (or Execution log) shows what was created.
 *
 * It finds the property by its web stream's Measurement ID, then:
 *  - registers the event parameters as custom dimensions, and `results` / `hidden` as custom metrics;
 *  - sets event data retention to 14 months (the default is 2).
 */
const MEASUREMENT_ID = "G-7LL3LYPPGT";

const DIMENSIONS = [
  ["where", "Where (page or list)"],
  ["filters", "Filters (types and tags)"],
  ["flags", "Flags (with image / link)"],
  ["sort", "Sort order"],
  ["no_results", "No results"],
  ["item_name", "Pick title"],
  ["kind", "Pick type"],
  ["tag", "Pick tag"],
  ["link", "Outbound link"],
  ["host", "Outbound host"],
  ["direction", "Direction (swipe / step)"],
  ["input", "Input (button / keyboard / scroll)"],
  ["collection", "Collection"],
  ["action", "Sign-up wall action"],
  ["type", "Change request type"],
  ["method", "Share method"],
  ["noun", "Preview wall noun"],
  ["signed_in", "Signed in"],
];
const METRICS = [
  ["results", "Search results"],
  ["hidden", "Picks behind the sign-up wall"],
];

function setup() {
  const property = findProperty_();
  Logger.log("Property: " + property);

  const haveDims = (AnalyticsAdmin.Properties.CustomDimensions.list(property, { pageSize: 200 }).customDimensions || []).map((d) => d.parameterName);
  DIMENSIONS.forEach(([param, name]) => {
    if (haveDims.includes(param)) return Logger.log("dimension exists: " + param);
    AnalyticsAdmin.Properties.CustomDimensions.create({ parameterName: param, displayName: name, scope: "EVENT" }, property);
    Logger.log("dimension created: " + param);
  });

  const haveMetrics = (AnalyticsAdmin.Properties.CustomMetrics.list(property, { pageSize: 200 }).customMetrics || []).map((m) => m.parameterName);
  METRICS.forEach(([param, name]) => {
    if (haveMetrics.includes(param)) return Logger.log("metric exists: " + param);
    AnalyticsAdmin.Properties.CustomMetrics.create({ parameterName: param, displayName: name, scope: "EVENT", measurementUnit: "STANDARD" }, property);
    Logger.log("metric created: " + param);
  });

  AnalyticsAdmin.Properties.updateDataRetentionSettings(
    { eventDataRetention: "FOURTEEN_MONTHS", resetUserDataOnNewActivity: true },
    property + "/dataRetentionSettings",
    { updateMask: "eventDataRetention,resetUserDataOnNewActivity" },
  );
  Logger.log("data retention: 14 months");
}

/** The property whose web stream has MEASUREMENT_ID. */
function findProperty_() {
  let token;
  do {
    const page = AnalyticsAdmin.AccountSummaries.list({ pageSize: 200, pageToken: token });
    for (const acc of page.accountSummaries || []) {
      for (const p of acc.propertySummaries || []) {
        const streams = AnalyticsAdmin.Properties.DataStreams.list(p.property).dataStreams || [];
        if (streams.some((s) => s.webStreamData && s.webStreamData.measurementId === MEASUREMENT_ID)) return p.property;
      }
    }
    token = page.nextPageToken;
  } while (token);
  throw new Error("No property with a web stream " + MEASUREMENT_ID + " was found for this Google account.");
}
