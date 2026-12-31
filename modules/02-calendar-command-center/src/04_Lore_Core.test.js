const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("./06_Lore_Core.gs");

test("Eclipse catalog has exactly 20 verified eclipses (10 solar + 10 lunar)", () => {
  assert.equal(core.ECLIPSE_CATALOG_2027_2030.length, 20);
  const solar = core.ECLIPSE_CATALOG_2027_2030.filter(e => e.kind === "Solar").length;
  const lunar = core.ECLIPSE_CATALOG_2027_2030.filter(e => e.kind === "Lunar").length;
  assert.equal(solar, 10);
  assert.equal(lunar, 10);
});

test("Haversine distance Dhaka -> Chattogram is ~210-240 km", () => {
  const km = core.haversineKm(23.8103, 90.4125, 22.3569, 91.7832);
  assert.ok(km > 200 && km < 250, `Expected ~215km, got ${km}`);
});

test("Dhaka daylight is shorter in January (~10.7h) than June (~13.5h)", () => {
  const jan = core.computeDhakaSunTimes("2027-01-01");
  const jun = core.computeDhakaSunTimes("2027-06-21");
  assert.ok(jan.daylightMins > 620 && jan.daylightMins < 670, `Jan got ${jan.daylightMins}m`);
  assert.ok(jun.daylightMins > 790 && jun.daylightMins < 840, `Jun got ${jun.daylightMins}m`);
});

test("Rocket launch priority filter separates major vs minor", () => {
  assert.equal(core.classifyLaunch({ lsp_name: "SpaceX", name: "Falcon 9 Block 5 | Starlink" }), "major");
  assert.equal(core.classifyLaunch({ lsp_name: "Unknown SmallSat Co", name: "TinySat-1" }), "minor");
});

test("Earthquake filter keeps M6.8 global & M4.8 near Dhaka, drops M5.1 in Chile", () => {
  const mock = [
    { id: "q1", properties: { mag: 6.8, place: "Pacific", time: 1700000000000 }, geometry: { coordinates: [170, -10, 30] } },
    { id: "q2", properties: { mag: 4.8, place: "Sylhet, BD", time: 1700000000000 }, geometry: { coordinates: [91.87, 24.89, 15] } },
    { id: "q3", properties: { mag: 5.1, place: "Chile", time: 1700000000000 }, geometry: { coordinates: [-70, -33, 50] } }
  ];
  const kept = core.filterEarthquakes(mock, 23.8103, 90.4125, 6.5, 4.5, 500);
  assert.deepEqual(kept.map(q => q.id), ["q1", "q2"]);
});

test("NOAA Kp parser handles legacy array-of-arrays and filters G3+ (Kp >= 7)", () => {
  const mock = [
    ["time_tag", "Kp", "a_running", "station_count"],
    ["2027-01-01 00:00:00.000", "3.00", "15", "8"],
    ["2027-01-01 03:00:00.000", "7.33", "154", "8"]
  ];
  const res = core.filterStrongSolarStorms(mock, 7);
  assert.equal(res.length, 1);
  assert.equal(res[0].gScale, "G3 Strong");
});

test("Daily lore card contract ALWAYS enforces transparency: transparent (Free)", () => {
  const card = core.buildDailyLoreCard({
    day: { yyyyMMdd: "2027-01-01", nextYyyyMMdd: "2027-01-02", label: "Jan 1" },
    holidays: [],
    events: [{ year: 1970, text: "Unix Epoch begins." }],
    births: [],
    deaths: [],
    tfa: { title: "Unix", extract: "Operating system.", url: "https://en.wikipedia.org/wiki/Unix" },
    sunTimes: core.computeDhakaSunTimes("2027-01-01"),
    minorLaunches: [{ name: "TestSat", status: "Go", provider: "Co", dhakaTimeStr: "Jan 1, 9:00 PM" }],
    sig: "test"
  });
  assert.equal(card.transparency, "transparent");
  assert.ok(card.description.includes("DHAKA DAYLIGHT"));
  assert.ok(card.description.includes("FEATURED ARTICLE"));
  assert.ok(card.description.includes("MINOR ROCKET LAUNCHES"));
});

test("Tabular Hijri converter returns valid month 1..12 and day 1..30", () => {
  const h = core.getHijriApprox("2027-02-21");
  assert.ok(h.month >= 1 && h.month <= 12);
  assert.ok(h.day >= 1 && h.day <= 30);
});