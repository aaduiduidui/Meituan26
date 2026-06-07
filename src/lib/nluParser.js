import { PROVINCE_CITY_DATA } from "../data/chinaProvincesCities.js";

const SCENE_KEYWORDS = [
  { key: "family", words: ["孩子", "小孩", "娃", "宝宝", "亲子", "家庭", "儿子", "女儿"] },
  { key: "couple", words: ["老婆", "老公", "情侣", "约会", "女朋友", "男朋友", "爱人"] },
  { key: "solo", words: ["一个人", "独处", "自己", "单人"] },
  { key: "friends", words: ["朋友", "同事", "同学", "聚会", "小张", "小王", "姐姐", "哥哥", "妹妹", "弟弟", "闺蜜"] },
];

const BUDGET_KEYS = [
  { key: "low", max: 200 },
  { key: "medium", max: 500 },
  { key: "high", max: 1000 },
  { key: "luxury", max: Infinity },
];

const normalizeName = (name) => name.replace(/省|市|自治区|特别行政区|壮族|回族|维吾尔/g, "");

const unique = (items) => Array.from(new Set(items.filter(Boolean)));

const aliasesFor = (name) => unique([name, normalizeName(name)]).filter((item) => item.length >= 2);

const toBudgetKey = (maxBudget) => {
  const hit = BUDGET_KEYS.find((item) => maxBudget <= item.max);
  return hit?.key || "medium";
};

const includesAny = (text, words) => words.some((word) => text.includes(word));

function toHour(hour, period) {
  let value = Number(hour);
  if (Number.isNaN(value)) return null;
  if (period === "凌晨" && value === 12) return 0;
  if ((period === "下午" || period === "晚上") && value < 12) value += 12;
  if (period === "中午" && value < 11) value += 12;
  return value;
}

function findProvince(text) {
  return PROVINCE_CITY_DATA.find((provinceItem) =>
    aliasesFor(provinceItem.name).some((alias) => text.includes(alias))
  );
}

function findCity(text, provinceItem) {
  const pools = provinceItem ? [provinceItem] : PROVINCE_CITY_DATA;
  const candidates = [];

  for (const province of pools) {
    for (const city of province.cities) {
      const matchedAlias = aliasesFor(city.name)
        .sort((a, b) => b.length - a.length)
        .find((alias) => text.includes(alias));

      if (matchedAlias) {
        candidates.push({ province, city, matchedAlias });
      }
    }
  }

  if (!candidates.length) {
    if (provinceItem?.cities.length === 1) {
      const onlyCity = provinceItem.cities[0];
      const sameName = normalizeName(onlyCity.name) === normalizeName(provinceItem.name);
      if (sameName) return { province: provinceItem, city: onlyCity, matchedAlias: normalizeName(onlyCity.name) };
    }
    return null;
  }

  candidates.sort((a, b) => b.matchedAlias.length - a.matchedAlias.length);
  return candidates[0];
}

function stripKnownLocationParts(text, parts) {
  let rest = text;
  for (const part of parts) {
    for (const alias of aliasesFor(part).sort((a, b) => b.length - a.length)) {
      rest = rest.replace(alias, " ");
    }
  }
  return rest;
}

function parseDistrictAndStreet(text, province, city) {
  const rest = stripKnownLocationParts(text, [province, city]);
  const districtMatch = rest.match(/([\u4e00-\u9fa5]{1,10}(?:新区|区|县|旗))/);
  const district = districtMatch?.[1] || "";

  let street = "";
  if (district) {
    const afterDistrict = rest.slice(rest.indexOf(district) + district.length);
    const streetMatch = afterDistrict.match(/([\u4e00-\u9fa5]{1,10}(?:街道|镇|乡))/);
    street = streetMatch?.[1] || "";
  }

  return { district, street };
}

function parseLocation(text) {
  const explicitProvince = findProvince(text);
  const cityMatch = findCity(text, explicitProvince);
  const province = explicitProvince?.name || cityMatch?.province.name || "";
  const city = cityMatch?.city.name || "";
  const { district, street } = parseDistrictAndStreet(text, province, city);

  return { province, city, district, street };
}

function parseTimeRange(text) {
  const range = text.match(/(上午|下午|晚上|中午|凌晨)?\s*(\d{1,2})\s*(?:点|:00)?\s*(?:到|至|-|—|~)\s*(上午|下午|晚上|中午|凌晨)?\s*(\d{1,2})\s*(?:点|:00)?/);
  if (!range) return null;

  const startPeriod = range[1] || "";
  const endPeriod = range[3] || startPeriod;
  const startHour = toHour(range[2], startPeriod);
  let endHour = toHour(range[4], endPeriod);

  if (startHour === null || endHour === null) return null;
  if (endHour <= startHour && endHour <= 12) endHour += 12;
  if (endHour <= startHour) endHour = Math.min(startHour + 4, 22);

  return {
    startHour: Math.max(8, Math.min(startHour, 21)),
    endHour: Math.max(9, Math.min(endHour, 22)),
  };
}

function parseBudget(text) {
  const budgetMatch = text.match(/预算[^\d]*(\d{2,5})/) || text.match(/(\d{2,5})\s*(?:元|块|以内|以下|左右)/);
  if (!budgetMatch) return null;

  const maxBudget = Number(budgetMatch[1]);
  if (Number.isNaN(maxBudget)) return null;

  return {
    maxBudget,
    budgetKey: toBudgetKey(maxBudget),
  };
}

function parsePeopleAndScene(text) {
  const explicitPeople = text.match(/(\d{1,2})\s*(?:个人|人)/);
  const childAge = text.match(/(\d{1,2})\s*岁[^，。,.；;、\s]*(?:孩子|小孩|娃|宝宝)/);
  const companions = [];

  if (includesAny(text, ["老婆", "媳妇", "爱人"])) companions.push("老婆");
  if (includesAny(text, ["老公", "爱人"])) companions.push("老公");
  if (text.includes("姐姐")) companions.push("姐姐");
  if (text.includes("哥哥")) companions.push("哥哥");
  if (text.includes("妹妹")) companions.push("妹妹");
  if (text.includes("弟弟")) companions.push("弟弟");
  if (text.includes("闺蜜")) companions.push("闺蜜");
  if (includesAny(text, ["朋友", "同事", "同学"])) companions.push("朋友");
  if (includesAny(text, ["孩子", "小孩", "娃", "宝宝"])) {
    companions.push(childAge ? `${childAge[1]}岁孩子` : "孩子");
  }

  let peopleCount = explicitPeople ? Number(explicitPeople[1]) : null;
  if (!peopleCount && companions.length) peopleCount = companions.length + 1;

  const people = peopleCount >= 5
    ? "5人以上"
    : peopleCount >= 3
      ? "3-4人"
      : peopleCount === 2
        ? "2人"
        : peopleCount === 1
          ? "1人"
          : "3-4人";

  let scene = "friends";
  for (const item of SCENE_KEYWORDS) {
    if (includesAny(text, item.words)) {
      scene = item.key;
      break;
    }
  }

  return { people, peopleCount, scene, companions };
}

function parseMeal(text) {
  if (!includesAny(text, ["吃饭", "晚饭", "晚餐", "午饭", "午餐", "下午茶", "餐厅"])) {
    return { needsMeal: false, mealType: "" };
  }

  if (includesAny(text, ["晚饭", "晚餐"])) return { needsMeal: true, mealType: "晚饭" };
  if (includesAny(text, ["午饭", "午餐"])) return { needsMeal: true, mealType: "午饭" };
  if (text.includes("下午茶")) return { needsMeal: true, mealType: "下午茶" };
  return { needsMeal: true, mealType: "餐饮" };
}

function parseShareContact(text) {
  const match = text.match(/(?:发给|发送给|同步给|告诉)([^，。,.；;、\s]{1,6})/);
  return match?.[1] || "";
}

export function parseDayCount(text) {
  if (/两天|二天|2\s*天|两日|2\s*日/.test(text)) return 2;
  if (/三天|3\s*天|三日|3\s*日/.test(text)) return 3;
  if (/周末|周六.*周日|周日.*周六/.test(text)) return 2;
  if (/一天|1\s*天|单日|一日/.test(text)) return 1;
  return 1;
}

export function parseTripType(text, dayCount) {
  if (dayCount >= 2 || /周末|周六|周日/.test(text)) return "weekend";
  return "single";
}

function resolveTimeForTrip(text, parsedTime, dayCount) {
  if (parsedTime) return parsedTime;
  if (dayCount >= 2) {
    return { startHour: 9, endHour: 21 };
  }
  return null;
}

export function parseNaturalLanguageGoal(rawText) {
  const text = rawText.trim();
  if (!text) {
    return {
      rawText,
      fields: null,
      missing: ["一句话目标"],
      confidence: 0,
      summaryItems: [],
    };
  }

  const location = parseLocation(text);
  const dayCount = parseDayCount(text);
  const tripType = parseTripType(text, dayCount);
  const time = resolveTimeForTrip(text, parseTimeRange(text), dayCount);
  const budget = parseBudget(text);
  const people = parsePeopleAndScene(text);
  const meal = parseMeal(text);
  const contactToShare = parseShareContact(text);
  const distancePreference = includesAny(text, ["别太远", "附近", "就近", "不要太远"]) ? "就近优先" : "";
  const softPreferences = [
    distancePreference,
    meal.needsMeal ? `安排${meal.mealType}` : "",
    contactToShare ? `确认后发给${contactToShare}` : "",
  ].filter(Boolean);

  const fields = {
    location,
    time,
    dayCount,
    tripType,
    budgetKey: budget?.budgetKey || "medium",
    budgetMax: budget?.maxBudget || null,
    people: people.people,
    peopleCount: people.peopleCount,
    scene: people.scene,
    companions: people.companions,
    needsMeal: meal.needsMeal,
    mealType: meal.mealType,
    distancePreference,
    contactToShare,
    softPreferences,
    hardConstraints: [
      location.city ? `城市：${location.city}` : "",
      time ? `时间：${time.startHour}:00-${time.endHour}:00` : "",
      budget?.maxBudget ? `预算不超过 ¥${budget.maxBudget}` : "",
    ].filter(Boolean),
  };

  const missing = [];
  if (!location.city) missing.push("城市");
  if (!time) missing.push("时间窗口");
  if (!budget?.maxBudget) missing.push("预算");

  const confidence = Math.max(0.3, 1 - missing.length * 0.18);
  const summaryItems = [
    { label: "地点", value: [location.province, location.city, location.district].filter(Boolean).join(" ") || "待补充" },
    { label: "天数", value: dayCount >= 2 ? `${dayCount}天` : "1天" },
    { label: "时间", value: time ? `${time.startHour}:00-${time.endHour}:00` : "待补充" },
    { label: "预算", value: budget?.maxBudget ? `¥${budget.maxBudget}以内` : "待补充" },
    { label: "人群", value: people.companions.length ? [people.people, ...people.companions].join(" / ") : people.people },
    { label: "场景", value: people.scene },
    { label: "餐饮", value: meal.needsMeal ? meal.mealType : "未明确" },
    { label: "协同", value: contactToShare ? `发给${contactToShare}` : "未指定" },
  ];

  return { rawText, fields, missing, confidence, summaryItems };
}
