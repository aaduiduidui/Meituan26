import { PROVINCE_CITY_DATA } from "../data/chinaProvincesCities.js";
import { requestDeepSeekChat } from "./deepseekClient.js";
import { parseDayCount, parseNaturalLanguageGoal, parseTripType } from "./nluParser.js";

const SCENE_LABEL = {
  family: "亲子时光",
  friends: "朋友聚会",
  couple: "情侣约会",
  solo: "独处充电",
};

const BUDGET_KEYS = [
  { key: "low", max: 200 },
  { key: "medium", max: 500 },
  { key: "high", max: 1000 },{ key: "luxury", max: Infinity },
];

const DEFAULT_BUDGET_PER_PERSON = 100;
const MIN_ACTIONABLE_TEXT_LENGTH = 4;
const GENERATION_REQUIRED_FIELDS = new Set(["城市"]);
const INTENT_KEYWORDS = [
  "帮我", "规划", "安排", "行程", "活动", "出行", "游", "玩", "逛", "吃", "饭",
  "聚会", "约会", "朋友", "同学", "同事", "亲子", "孩子", "老婆", "老公",
  "下班", "下课", "到达", "晚餐", "晚饭", "火锅", "菌菇", "餐厅",
  "下午", "晚上", "上午", "周末", "周六", "周日", "今天", "明天",
  "预算", "地铁", "附近", "中间", "不要太远", "别太远", "发给",
];

const KNOWN_LANDMARKS = [
  {
    names: ["复旦大学江湾校区", "复旦江湾校区", "江湾校区"],
    name: "复旦大学江湾校区",
    province: "上海市",
    city: "上海市",
    district: "杨浦区",
    transportHint: "江湾体育场/三门路地铁站周边",
  },
  {
    names: ["复旦大学张江校区", "复旦张江校区", "张江校区"],
    name: "复旦大学张江校区",
    province: "上海市",
    city: "上海市",
    district: "浦东新区",
    transportHint: "张江高科/广兰路地铁站周边",
  },
];

const normalizeName = (name = "") => name.replace(/省|市|自治区|特别行政区|壮族|回族|维吾尔/g, "");

const toBudgetKey = (maxBudget) => {
  const value = Number(maxBudget);
  if (!value) return "medium";
  return BUDGET_KEYS.find((item) => value <= item.max)?.key || "medium";
};

const peopleLabel = (count) => {
  const value = Number(count);
  if (!value) return "3-4人";
  if (value >= 5) return "5人以上";
  if (value >= 3) return "3-4人";
  if (value === 2) return "2人";
  return "1人";
};

const cleanArray = (value) => Array.isArray(value) ? value.filter(Boolean) : [];

const firstNonEmpty = (...values) => values.find((value) => value !== undefined && value !== null && value !== "") || "";

function isMeaningfulGoalText(rawText = "") {
  const text = rawText.trim();
  if (!text) return false;
  if(/^\d+$/.test(text)) return false;

  const chineseChars = text.match(/[\u4e00-\u9fa5]/g)?.length || 0;
  if (chineseChars === 0) return false;
  if (chineseChars >= 8&& INTENT_KEYWORDS.some((word) => text.includes(word))) return true;

  const localResult = parseNaturalLanguageGoal(text);
  const hasParsedSignal = Boolean(
    localResult.fields?.location?.city|| localResult.fields?.time
    || localResult.fields?.budgetMax|| localResult.fields?.peopleCount
    || localResult.fields?.softPreferences?.length
  );

  if (hasParsedSignal) return true;
  if (text.length < MIN_ACTIONABLE_TEXT_LENGTH && !INTENT_KEYWORDS.some((word) => text.includes(word))) {
    return false;
  }

  return hasParsedSignal || INTENT_KEYWORDS.some((word) => text.includes(word)) || extractKnownLandmarkOrigins(text).length > 0;
}

function invalidGoalResult(rawText, message = "我还没看懂这句话想安排什么，可以补充地点、时间、人数或想做的事。") {
  return {
    rawText,
    fields: null,
    missing: [],
    confidence: 0,
    source: "输入检查",
    summaryItems: [],
    hardConstraintItems: [],
    softConstraintItems: [],
    originItems: [],
    ambiguities: [],
    intentSummary: "",
    invalidReason: message,
  };
}

const MISSING_LABELS = {
  province: "省份",
  city: "城市",
  district: "区县",
  street: "具体街道/出发地",
  startHour: "开始时间",
  endHour: "结束时间",
  time: "时间窗口",
  budgetMax: "预算",
  budgetPerPerson: "人均预算",
  peopleCount: "人数",
  companions: "同行人",
  scene: "出行场景",
  "meal需求": "餐饮需求",
  meal: "餐饮需求",
  needsMeal: "餐饮需求",
  mealType: "餐饮需求",
  originLocations: "出发点",
  hardConstraints: "硬性条件",
  softConstraints: "偏好",
  executionIntents: "执行偏好",
  missingFields: "缺失信息",
};

const INTERNAL_TERM_LABELS = [
  [/originLocations(?:\[\d+\])?(?:\.\w+)?/g, "出发点"],
  [/hardConstraints(?:\.\w+)?/g, "硬性条件"],
  [/softConstraints(?:\[\d+\])?(?:\.\w+)?/g, "偏好"],
  [/executionIntents(?:\.\w+)?/g, "执行偏好"],
  [/missingFields/g, "缺失信息"],
  [/startHour/g, "开始时间"],
  [/endHour/g, "结束时间"],
  [/peopleCount/g, "人数"],
  [/budgetMax/g, "预算"],
  [/budgetPerPerson/g, "人均预算"],
  [/locationStrategy/g, "地点偏好"],
  [/transportHint/g, "交通提示"],
  [/needsMeal/g, "是否用餐"],
  [/mealType/g, "餐饮类型"],
  [/contactToShare/g, "分享对象"],
];

const normalizeMissingField = (item) => {
  const raw = String(item || "").trim();
  if (!raw) return "";

  const key = raw
    .replace(/^hardConstraints\./, "")
    .replace(/^location\./, "");

  const originMatch = key.match(/^originLocations\[\d+\]\.(\w+)$/);
  if (originMatch) {
    const originField = originMatch[1];
    const originLabels = {
      name: "出发点名称",
      province: "出发点省份",
      city: "出发点城市",
      district: "出发点区县",
      street: "出发点街道",
      transportHint: "出行方式",
    };
    return originLabels[originField] || "出发点";
  }

  if (key === "time.startHour") return "开始时间";
  if (key === "time.endHour") return "结束时间";
  if (key.startsWith("time.")) return "时间窗口";
  if (key.startsWith("executionIntents.meal")) return "餐饮需求";
  if (key.startsWith("originLocations")) return "出发点";
  if (/^[a-zA-Z]+(?:[.[].*)?$/.test(key)) return MISSING_LABELS[key] || "";

  return MISSING_LABELS[key] || MISSING_LABELS[raw] || raw;
};

const normalizeMissingFields = (items) => Array.from(new Set(
  cleanArray(items).map(normalizeMissingField).filter(Boolean)
));

const normalizeGenerationMissingFields = (items, fields = {}) => {
  const missing = normalizeMissingFields(items).filter((item) => GENERATION_REQUIRED_FIELDS.has(item));
  if (!fields.location?.city && !missing.includes("城市")) missing.push("城市");
  return Array.from(new Set(missing));
};

const localizeInternalText = (value = "") => {
  let text = String(value || "").trim();
  if (!text) return "";

  for (const [pattern, label] of INTERNAL_TERM_LABELS) {
    text = text.replace(pattern, label);
  }

  return text;
};

const normalizeAmbiguities = (items) => Array.from(new Set(
  cleanArray(items)
    .map(localizeInternalText)
    .filter((item) => item &&!/[a-zA-Z_]+\.[a-zA-Z_]+/.test(item))
));

function extractKnownLandmarkOrigins(text) {
  return KNOWN_LANDMARKS.filter((landmark) =>
    landmark.names.some((name) => text.includes(name))
  ).map((landmark) => {
    const role = text.includes(`朋友住在${landmark.name}`) || text.includes(`朋友住${landmark.name}`)
      ? "朋友"
      : text.includes(`我住在${landmark.name}`) || text.includes(`我住${landmark.name}`)
        ? "我"
        : "";

    return {
      role,
      name: landmark.name,
      province: landmark.province,
      city: landmark.city,
      district: landmark.district,
      transportHint: landmark.transportHint,
    };
  });
}

function normalizeOriginLocations(rawOrigins, rawText) {
  const landmarkOrigins = extractKnownLandmarkOrigins(rawText);
  const llmOrigins = cleanArray(rawOrigins).map((origin) => ({
    role: origin.role || "",
    name: origin.name || "",
    province: origin.province || "",
    city: origin.city || "",
    district: origin.district || "",
    street: origin.street || "",
    transportHint: origin.transportHint || "",
  })).filter((origin) => origin.name || origin.district || origin.city);

  const merged = [...llmOrigins];
  for (const landmark of landmarkOrigins) {
    const index = merged.findIndex((origin) =>
      origin.name.includes(landmark.name) || landmark.name.includes(origin.name)
    );

    if (index >= 0) {
      merged[index] = {
        ...merged[index],
        ...landmark,
        role: merged[index].role || landmark.role,
      };
    } else {
      merged.push(landmark);
    }
  }

  return merged;
}

function findProvince(name) {
  if (!name) return null;
  const normalized = normalizeName(name);
  return PROVINCE_CITY_DATA.find((item) =>
    item.name === name || normalizeName(item.name) === normalized
  );
}

function findCity(name, provinceItem) {
  if (!name) return null;
  const normalized = normalizeName(name);
  const pools = provinceItem ? [provinceItem] : PROVINCE_CITY_DATA;

  for (const province of pools) {
    const city = province.cities.find((item) =>
      item.name === name || normalizeName(item.name) === normalized
    );
    if (city) return { province, city };
  }

  return null;
}

function normalizeLocation(rawLocation = {}, ambiguities = []) {
  const provinceItem = findProvince(rawLocation.province);
  const cityMatch = findCity(rawLocation.city, provinceItem);
  let province = provinceItem?.name || cityMatch?.province.name || rawLocation.province || "";
  let city = cityMatch?.city.name || "";

  if (rawLocation.city && !city) {
    ambiguities.push(`城市"${rawLocation.city}"未在${province || "省市表"}中确认`);
  }

  if (provinceItem && rawLocation.city && !cityMatch) {
    city = "";
  }

  if (!province && cityMatch?.province.name) {
    province = cityMatch.province.name;
  }

  return {
    province,
    city,
    district: sanitizeDistrict(rawLocation.district),
    street: rawLocation.street || "",
  };
}

function sanitizeDistrict(value = "") {
  const district = String(value).trim();
  if (!district) return "";
  if (/(大学|校区|我住|朋友住|住在)/.test(district)) return "";
  if (!/^[\u4e00-\u9fa5]{1,8}(新区|区|县|旗)$/.test(district)) return "";
  return district;
}

function normalizeTime(rawHard = {}, fallbackFields = {}) {
  const startHour = Number(rawHard.startHour ?? fallbackFields.time?.startHour);
  const endHour = Number(rawHard.endHour ?? fallbackFields.time?.endHour);
  if (!startHour || !endHour || endHour <= startHour) return fallbackFields.time || null;

  return {
    startHour: Math.max(8, Math.min(startHour, 21)),
    endHour: Math.max(9, Math.min(endHour, 22)),
  };
}

function buildSummary(fields) {
  const locationText = [fields.location.province, fields.location.city, fields.location.district].filter(Boolean).join(" ");
  return [
    locationText ? { label: "地点", value: locationText } : null,
    fields.time ? { label: "时间", value: `${fields.time.startHour}:00-${fields.time.endHour}:00` } : null,
    fields.budgetMax ? { label: "预算", value: `¥${fields.budgetMax}以内${fields.budgetDefaulted ? "（默认人均¥100）" : ""}` } : null,
    fields.people ? { label: "人群", value: fields.companions?.length ? [fields.people, ...fields.companions].join(" / ") : fields.people } : null,
    fields.scene ? { label: "场景", value: fields.scene } : null,
    fields.needsMeal ? { label: "餐饮", value: fields.mealType || "餐饮" } : null,
  ].filter(Boolean);
}

function fallbackWithSource(rawText, errorMessage = "") {
  const fallback = parseNaturalLanguageGoal(rawText);
  const originLocations = normalizeOriginLocations([], rawText);
  const landmarkLocation = originLocations.find((origin) => origin.city);
  const peopleCount = fallback.fields?.peopleCount || (originLocations.length ? originLocations.length : null);
  const budgetDefaulted = !fallback.fields?.budgetMax;
  const budgetMax = fallback.fields?.budgetMax || DEFAULT_BUDGET_PER_PERSON * Math.max(peopleCount || 1, 1);
  const location = {
    province: fallback.fields?.location?.province || landmarkLocation?.province || "",
    city: fallback.fields?.location?.city || landmarkLocation?.city || "",
    district: sanitizeDistrict(fallback.fields?.location?.district),
    street: fallback.fields?.location?.street || "",
  };
  const dayCount = parseDayCount(rawText);
  const tripType = parseTripType(rawText, dayCount);
  const resolvedTime = dayCount >= 2 && !fallback.fields?.time
    ? { startHour: 9, endHour: 21 }
    : fallback.fields?.time;
  const fields = fallback.fields ? {
    ...fallback.fields,
    location,
    dayCount,
    tripType,
    time: resolvedTime,
    originLocations,
    budgetMax,
    budgetPerPerson: budgetDefaulted ? DEFAULT_BUDGET_PER_PERSON : null,
    budgetDefaulted,
    budgetKey: toBudgetKey(budgetMax),
    peopleCount,
    people: peopleLabel(peopleCount),
    softConstraints: fallback.fields.softPreferences?.map((text) => ({
      type: "preference",
      text,
      priority: "medium",
    })) || [],} : null;
  const ambiguities = budgetDefaulted
    ? [`未设置预算，已按人均 ¥${DEFAULT_BUDGET_PER_PERSON} 默认，可在预算范围中修改`]
    : [];
  const missing = normalizeGenerationMissingFields(fallback.missing || [], { location });

  return {
    ...fallback,
    fields,
    missing,
    source: "规则兜底",
    parserError: errorMessage,
    hardConstraintItems: [
      fields?.location?.city ? `城市：${fields.location.city}` : "",
      originLocations.length ? `出发点：${originLocations.map((origin) => `${origin.name}${origin.district ? `（${origin.district}）` : ""}`).join(" / ")}` : "",
      fields?.time ? `时间：${fields.time.startHour}:00-${fields.time.endHour}:00` : "",
      fields?.budgetMax ? `${budgetDefaulted ? "默认" : ""}预算：${budgetDefaulted ? `人均 ¥${DEFAULT_BUDGET_PER_PERSON}，总计 ` : "不超过 "}¥${fields.budgetMax}` : "",
      fields?.peopleCount ? `人数：${fields.peopleCount}人` : "",
    ].filter(Boolean),
    softConstraintItems: fields?.softPreferences?.map((text) => ({
      type: "preference",
      text,
      priority: "medium",
    })) || [],
    originItems: originLocations,
    summaryItems: fields ? buildSummary(fields, "规则兜底") : fallback.summaryItems,
    ambiguities,
    intentSummary: "已使用本地规则解析，建议补充关键信息后再生成。",
  };
}

function normalizeLlmResult(rawText, llmData) {
  const fallback = parseNaturalLanguageGoal(rawText);
  const fallbackFields = fallback.fields || {};
  const hard = llmData.hardConstraints || {};
  const ambiguities = normalizeAmbiguities(llmData.ambiguities);
  const originLocations = normalizeOriginLocations(llmData.originLocations, rawText);
  const landmarkLocation = originLocations.find((origin) => origin.city);
  const location = normalizeLocation({
    province: firstNonEmpty(hard.province, fallbackFields.location?.province, landmarkLocation?.province),
    city: firstNonEmpty(hard.city, fallbackFields.location?.city, landmarkLocation?.city),
    district: firstNonEmpty(hard.district, fallbackFields.location?.district),
    street: firstNonEmpty(hard.street, fallbackFields.location?.street),
  }, ambiguities);
  const time = normalizeTime(hard, fallbackFields);
  const peopleCount = Number(hard.peopleCount ?? fallbackFields.peopleCount) || null;
  const budgetFromUser = Number(hard.budgetMax ?? fallbackFields.budgetMax) || null;
  const budgetDefaulted = !budgetFromUser;
  const budgetPerPerson = budgetDefaulted ? DEFAULT_BUDGET_PER_PERSON : Number(hard.budgetPerPerson) || null;
  const budgetMax = budgetFromUser || DEFAULT_BUDGET_PER_PERSON * Math.max(peopleCount || 1, 1);
  const companions = cleanArray(hard.companions).length
    ? cleanArray(hard.companions)
    : cleanArray(fallbackFields.companions);
  const scene = ["family", "friends", "couple", "solo"].includes(hard.scene)
    ? hard.scene
    : fallbackFields.scene || "friends";
  const softConstraints = cleanArray(llmData.softConstraints).map((item) => ({
    type: item.type || "preference",
    text: item.text || "",
    priority: item.priority || "medium",
  })).filter((item) => item.text);
  const executionIntents = llmData.executionIntents || {};
  const mobility = executionIntents.mobility || (rawText.includes("地铁") ? "地铁" : "");
  const locationStrategy = executionIntents.locationStrategy || (rawText.includes("中间") ? "双方中间位置" : "");
  const mealType = executionIntents.mealType || fallbackFields.mealType || "";
  const needsMeal = Boolean(executionIntents.needsMeal ?? fallbackFields.needsMeal);
  const contactToShare = executionIntents.contactToShare || fallbackFields.contactToShare || "";
  const missing = normalizeMissingFields(llmData.missingFields);

  if (!location.city && !missing.includes("城市")) missing.push("城市");
  if (!time && !missing.includes("时间窗口")) missing.push("时间窗口");
  const budgetMissingIndex = missing.indexOf("预算");
  if (budgetMissingIndex >= 0) missing.splice(budgetMissingIndex, 1);
  const perPersonBudgetMissingIndex = missing.indexOf("人均预算");
  if (perPersonBudgetMissingIndex >= 0) missing.splice(perPersonBudgetMissingIndex, 1);
  const mealMissingIndex = missing.indexOf("餐饮需求");
  if (mealMissingIndex >= 0) {
    missing.splice(mealMissingIndex, 1);if (!ambiguities.some((item) => item.includes("餐饮"))) {
      ambiguities.push("未说明是否安排餐饮，可在后续规划中默认结合时间段安排");
    }
  }
  const originMissingLabels = [
    "具体街道/出发地",
    "出发地",
    "出发点",
    "出发点名称",
    "出发点省份",
    "出发点城市",
    "出发点区县",
    "出发点街道",
  ];
  for (const label of originMissingLabels) {
    const index = missing.indexOf(label);
    if (index >= 0&& (originLocations.length > 0 || location.city)) {
      missing.splice(index, 1);
    }
  }
  const districtMissingIndex = missing.indexOf("区县");
  if (districtMissingIndex >= 0 && originLocations.length >= 2 && locationStrategy) {
    missing.splice(districtMissingIndex, 1);
  }
  if (budgetDefaulted) {
    ambiguities.push(`未设置预算，已按人均 ¥${DEFAULT_BUDGET_PER_PERSON} 默认，可在预算范围中修改`);
  }
  const generationMissing = normalizeGenerationMissingFields(missing, { location });

  const hardConstraintItems = [
    location.city ? `城市：${location.city}` : "",
    location.district ? `区域：${location.district}` : "",
    originLocations.length ? `出发点：${originLocations.map((origin) => `${origin.name}${origin.district ? `（${origin.district}）` : ""}`).join(" / ")}` : "",
    time ? `时间：${time.startHour}:00-${time.endHour}:00` : "",
    budgetMax ? `${budgetDefaulted ? "默认" : ""}预算：${budgetDefaulted ? `人均 ¥${DEFAULT_BUDGET_PER_PERSON}，总计 ` : "不超过 "}¥${budgetMax}` : "",
    peopleCount ? `人数：${peopleCount}人` : "",
  ].filter(Boolean);

  const enrichedSoftConstraints = [...softConstraints];
  if (mobility && !enrichedSoftConstraints.some((item) => item.type === "transport")) {
    enrichedSoftConstraints.push({ type: "transport", text: `${mobility}出行`, priority: "high" });
  }
  if (locationStrategy && !enrichedSoftConstraints.some((item) => item.text.includes("中间"))) {
    enrichedSoftConstraints.push({ type: "meeting_point", text: locationStrategy, priority: "high" });
  }

  const dayCount = Number(hard.dayCount) || parseDayCount(rawText);
  const tripType = hard.tripType || parseTripType(rawText, dayCount);

  const fields = {
    location,
    originLocations,
    time,
    dayCount,
    tripType,
    budgetKey: toBudgetKey(budgetMax),
    budgetMax,
    budgetPerPerson,
    budgetDefaulted,
    people: peopleLabel(peopleCount),
    peopleCount,
    scene,
    companions,
    needsMeal,
    mealType,
    distancePreference: softConstraints.find((item) => item.type === "distance")?.text || fallbackFields.distancePreference || "",
    contactToShare,
    softPreferences: enrichedSoftConstraints.map((item) => item.text),
    hardConstraints: hardConstraintItems,
    softConstraints: enrichedSoftConstraints,
    missingFields: generationMissing,
    ambiguities,
    executionIntents: {
      ...executionIntents,
      mobility,
      locationStrategy,
    },
    intentSummary: llmData.intentSummary || fallback.intentSummary || "",
  };

  return {
    rawText,
    fields,
    missing: generationMissing,
    confidence: Number(llmData.confidence) || Math.max(0.35, 1 - generationMissing.length * 0.15),
    source: "DeepSeek",
    summaryItems: buildSummary(fields, "DeepSeek"),
    hardConstraintItems,
    softConstraintItems: enrichedSoftConstraints,
    originItems: originLocations,
    ambiguities,
    intentSummary: fields.intentSummary,
  };
}

function extractJson(content) {
  const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/({[\s\S]*})/);
  return jsonMatch ? jsonMatch[1] : content;
}

export async function parseGoalWithLLM(rawText) {
  const systemPrompt = `你是一个本地生活Agent的任务理解模块。你的职责不是推荐行程，而是把用户一句自然语言目标解析为结构化 JSON。

要求：
1. 严格区分硬性约束和软性偏好。
2. 不要脑补不存在的信息。缺失就放入 missingFields。
3. 如果省市区组合看起来冲突，例如"浙江省 朝阳区"，不要强行补城市，把冲突放入 ambiguities。
4. startHour/endHour 使用 24 小时制整数。
5. 要理解自然语言里的事件时间，不要只识别"几点到几点"。例如"七点下班"、"19点下课"、"6点到达"表示用户在该时间之后才可开始；如果目标是晚餐、聚会、约会等且没有明确结束时间，请你根据语义推断合理 startHour/endHour，通常为开始后2-3 小时且不晚于 22 点，并在ambiguities 中说明该时间窗口来自语义推断。
6. 中文数字要转换成阿拉伯数字。结合"下班、晚餐、晚上、聚会"等夜间语义时，"七点"应理解为 19 点。
7. 建筑、学校、公司、校区等地点要尽量解析为 location 或 originLocations。对于全国唯一或高置信的知名高校/地标，可以使用常识补足省市区，例如"中国人民大学"通常应解析为北京市海淀区；不确定时才放入 ambiguities。例如"我七点在方舟大厦下班，想和中国人民大学的同学吃晚餐"应理解为用户从方舟大厦出发，对方与中国人民大学相关，晚餐聚会应排在下班后。
8. scene 只能是 family/friends/couple/solo。
9. priority 只能是 high/medium/low。
10. 只输出 JSON，不要输出 Markdown。

输出格式：
{
  "hardConstraints": {
    "province": "",
    "city": "",
    "district": "",
    "street": "",
    "startHour": null,
    "endHour": null,
    "budgetMax": null,
    "budgetPerPerson": null,
    "peopleCount": null,
    "companions": [],
    "scene": "friends"
  },
  "originLocations": [
    {
      "role": "我",
      "name": "复旦大学江湾校区",
      "province": "上海市",
      "city": "上海市",
      "district": "杨浦区",
      "street": "",
      "transportHint": "地铁出行"
    }
  ],
  "softConstraints": [
    { "type": "distance", "text": "别太远", "priority": "high" }
  ],
  "executionIntents": {
    "needsMeal": false,
    "mealType": "",
    "contactToShare": "",
    "mobility": "",
    "locationStrategy": ""
  },
  "missingFields": [],
  "ambiguities": [],
  "intentSummary": "",
  "confidence": 0.8
}`;

  const response = await requestDeepSeekChat(
    {
      model: "deepseek-chat",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: rawText }
      ],
      temperature: 0.1,
      max_tokens: 1200
    },
    { timeout: 12000 }
  );

  const content = response.data.choices?.[0]?.message?.content || "";
  const parsed = JSON.parse(extractJson(content));
  return normalizeLlmResult(rawText, parsed);
}

export async function parseGoal(rawText, { preferLLM = true } = {}) {
  if (!rawText.trim()) return invalidGoalResult(rawText, "先告诉我你想怎么安排，我再帮你智能识别。");
  if (!isMeaningfulGoalText(rawText)) return invalidGoalResult(rawText);
  if (!preferLLM) return fallbackWithSource(rawText);

  try {
    return await parseGoalWithLLM(rawText);
  } catch (error) {
    console.warn("LLM 目标解析失败，使用规则兜底:", error.message);
    return fallbackWithSource(rawText, error.message);
  }
}

export { SCENE_LABEL };
