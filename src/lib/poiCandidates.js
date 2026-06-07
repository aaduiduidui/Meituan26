import { ACTIVITIES } from "@/data/activities";
import { citiesMatch, filterByCity, normalizeCityKey, textMentionsCity } from "@/lib/cityUtils";
import { getMockPOIList } from "@/mock/localLifeTools";

const PRICE = { free: 0, low: 50, medium: 130, high: 280 };

const FOREIGN_CITY_MARKERS = [
  { city: "北京", patterns: [/798/, /三里屯/, /什刹海/, /朝阳公园/, /国家博物馆/, /工体/] },
  { city: "上海", patterns: [/TX淮海/, /淮海中路/, /陆家嘴/, /南京路/, /豫园/, /人民广场/] },
  { city: "深圳", patterns: [/深业上城/, /深圳湾/, /欢乐港湾/, /福田区彩色/] },
  { city: "广州", patterns: [/珠江新城/, /太古仓/, /点都德/, /广州动物园/] },
  { city: "成都", patterns: [/宽窄巷子/, /大熊猫繁育/, /大龙燚/] },
];

function buildTitleIndex() {
  const index = new Map();
  for (const activity of ACTIVITIES) {
    index.set(activity.title.trim().toLowerCase(), activity.city);
  }
  return index;
}

const TITLE_CITY_INDEX = buildTitleIndex();

export function getCityPOICandidates(city, scene, budgetMax = 500) {
  const mockItems = getMockPOIList(city).map((item) => ({
    title: item.title,
    category: item.category,
    location: item.location,
    price: item.price,
    tags: item.tags || [],
    source: "mock",
  }));

  const localItems = filterByCity(ACTIVITIES, city)
    .filter((item) => !scene || item.suitableFor.includes(scene))
    .filter((item) => (PRICE[item.priceLevel] || 0) <= budgetMax)
    .map((item) => ({
      title: item.title,
      category: item.category,
      location: item.location,
      price: item.priceText,
      tags: item.tags || [],
      source: "local",
    }));

  const seen = new Set();
  return [...mockItems, ...localItems].filter((item) => {
    const key = item.title.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function formatCandidatesForPrompt(candidates = [], city) {
  if (!candidates.length) {
    return `（暂无${city}候选列表，仍必须只推荐${city}市内真实场所）`;
  }
  return candidates
    .slice(0, 12)
    .map((item, index) => `${index + 1}. ${item.title}（${item.category}，${item.location}，${item.price}）`)
    .join("\n");
}

function stepMatchesForeignCity(step, targetCity) {
  const blob = `${step.title || ""} ${step.location || ""} ${step.desc || ""}`;
  const targetKey = normalizeCityKey(targetCity);

  for (const marker of FOREIGN_CITY_MARKERS) {
    if (citiesMatch(marker.city, targetCity)) continue;
    if (marker.patterns.some((pattern) => pattern.test(blob))) return marker.city;
  }

  const titleKey = (step.title || "").trim().toLowerCase();
  const indexedCity = TITLE_CITY_INDEX.get(titleKey);
  if (indexedCity && !citiesMatch(indexedCity, targetCity)) {
    return indexedCity;
  }

  for (const marker of FOREIGN_CITY_MARKERS) {
    if (citiesMatch(marker.city, targetCity)) continue;
    if (textMentionsCity(blob, marker.city) && !textMentionsCity(blob, targetCity)) {
      return marker.city;
    }
  }

  return null;
}

export function validateStepsCity(steps = [], city) {
  const invalid = [];
  const valid = [];

  for (const step of steps) {
    const foreignCity = stepMatchesForeignCity(step, city);
    if (foreignCity) {
      invalid.push({ step, foreignCity });
    } else {
      valid.push(step);
    }
  }

  return { valid, invalid, allValid: invalid.length === 0 };
}

export function replaceInvalidSteps(steps, city, candidates = []) {
  const { valid, invalid } = validateStepsCity(steps, city);
  if (invalid.length === 0) return steps;

  const usedTitles = new Set(valid.map((step) => step.title?.trim().toLowerCase()));
  const pool = candidates.length ? candidates : getCityPOICandidates(city);
  const replacements = [];

  for (const { step } of invalid) {
    const replacement = pool.find((item) => !usedTitles.has(item.title.trim().toLowerCase()));
    if (!replacement) continue;

    usedTitles.add(replacement.title.trim().toLowerCase());
    replacements.push({
      ...step,
      title: replacement.title,
      desc: replacement.desc || step.desc,
      location: replacement.location,
      price: replacement.price || step.price,
      category: replacement.category || step.category,
      tags: replacement.tags || step.tags,
    });
  }

  let replacementIndex = 0;
  return steps.map((step) => {
    const foreignCity = stepMatchesForeignCity(step, city);
    if (!foreignCity) return step;
    const next = replacements[replacementIndex];
    replacementIndex += 1;
    return next || step;
  });
}
