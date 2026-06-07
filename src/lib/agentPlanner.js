import {
  checkOpeningHours,
  checkRestaurantSeats,
  checkTicketAvailability,
  estimateTravelTime,
  getWeatherForecast,
  searchPOI,
  searchRestaurants,
} from "@/mock/localLifeTools";

const BUDGET_MAX = { low: 200, medium: 500, high: 1000, luxury: 99999 };

const fmt = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

const toMinutes = (hour) => Math.round(hour * 60);

const inferPeopleCount = (people) => {
  if (people === "1人") return 1;
  if (people === "2人") return 2;
  if (people === "5人以上") return 5;
  return 3;
};

const inferBudgetPerPerson = (parsed, maxBudget, peopleCount) => (
  Number(parsed?.budgetPerPerson)
  || Math.max(60, Math.round((Number(maxBudget) || 100) / Math.max(Number(peopleCount) || 1, 1)))
);

const buildFallbackDisplayTitle = (scene, softConstraints = []) => {
  const text = softConstraints.map((item) => item.text).join(" ");
  if (text.includes("中间") || text.includes("不要太远")) return "轻松会合";
  if (scene === "family") return "暖心小游";
  if (scene === "couple") return "晚风微醺";
  if (scene === "solo") return "自在慢游";
  return "今日小聚";
};

function pickBalancedArea(items) {
  const best = items[0];
  if (!best) return "";
  return best.area;
}

function buildMeetingPointAnalysis(items, originLocations) {
  if (originLocations.length < 2) return null;

  const grouped = items.reduce((acc, item) => {
    if (!item.area || !item.travel) return acc;
    if (!acc[item.area]) {
      acc[item.area] = {
        area: item.area,
        count: 0,
        avgMinutes: 0,
        balanceGap: 0,
        originTimes: item.travel.times,
      };
    }

    acc[item.area].count += 1;
    acc[item.area].avgMinutes += item.travel.avgMinutes;
    acc[item.area].balanceGap += item.travel.balanceGap;
    return acc;
  }, {});

  const candidates = Object.values(grouped)
    .map((item) => {
      const avgMinutes = Math.round(item.avgMinutes / item.count);
      const balanceGap = Math.round(item.balanceGap / item.count);
      return {
        ...item,
        avgMinutes,
        balanceGap,
        score: Math.round(avgMinutes + balanceGap * 1.5),
      };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 4);

  return {
    selectedArea: candidates[0]?.area || "",
    originNames: originLocations.map((origin) => origin.name),
    candidates,
  };
}

function isIndoorCandidate(item) {
  const tags = (item.tags || []).join(" ");
  return /室内|展览|博物馆|咖啡|餐饮|书店|桌游|商场/.test(`${tags} ${item.category || ""} ${item.desc || ""}`);
}

function isOutdoorCandidate(item) {
  const tags = (item.tags || []).join(" ");
  return /户外|散步|夜景|逛街|逛吃|江景|湖景|海景|公园|步行/.test(`${tags} ${item.category || ""} ${item.desc || ""}`);
}

function getWeatherFit(item, weather) {
  if (!weather) return { score: 0, tag: "" };

  const indoor = isIndoorCandidate(item);
  const outdoor = isOutdoorCandidate(item);
  const rainRisk = Number(weather.rainRisk) || 0;
  const temperature = Number(weather.current?.temperature) || 22;
  const difficultOutdoor = rainRisk >= 60 || temperature >= 30 || temperature <= 8;

  if (difficultOutdoor && indoor) {
    return { score: -18, tag: rainRisk >= 60 ? "雨天友好" : "室内休息" };
  }
  if (difficultOutdoor && outdoor) {
    return { score: 32, tag: rainRisk >= 60 ? "需备雨具" : "控制户外时长" };
  }
  if (!difficultOutdoor && outdoor) {
    return { score: -8, tag: "天气适宜" };
  }
  return { score: 0, tag: "" };
}

function applyWeatherPreference(items = [], weather) {
  return items.map((item) => {
    const fit = getWeatherFit(item, weather);
    return {
      ...item,
      weatherFit: fit,
      tags: fit.tag ? [...new Set([...(item.tags || []), fit.tag])] : (item.tags || []),
    };
  });
}

async function collectPlanningEvidence({
  city,
  district,
  budgetKey,
  budgetMax,
  startHour,
  endHour,
  people,
  scenes,
  agentGoal,
}) {
  const parsed = agentGoal?.parsed;
  if (!parsed) return null;

  const originLocations = parsed.originLocations || [];
  const peopleCount = parsed.peopleCount || inferPeopleCount(people);
  const scene = scenes?.[0] || parsed.scene || "friends";
  const maxBudget = Number(budgetMax) || parsed.budgetMax || BUDGET_MAX[budgetKey] || 500;
  const budgetPerPerson = inferBudgetPerPerson(parsed, maxBudget, peopleCount);

  if (!city && !parsed.location?.city) return null;
  const targetCity = city || parsed.location.city;

  const [weatherResult, poiResult, restaurantResult] = await Promise.all([
    getWeatherForecast({ city: targetCity }),
    searchPOI({ city: targetCity, scene, softConstraints: parsed.softConstraints }),
    searchRestaurants({ city: targetCity, budgetPerPerson }),
  ]);
  const weather = weatherResult.data;

  const allCandidates = [...poiResult.data, ...restaurantResult.data];
  if (!allCandidates.length) return null;

  const travelResult = await estimateTravelTime({
    originLocations,
    candidates: allCandidates,
  });
  const withTravel = applyWeatherPreference(travelResult.data, weather);
  const activityCandidates = withTravel.filter((item) => item.category !== "餐饮");
  const restaurantCandidates = withTravel.filter((item) => item.category === "餐饮");

  const [openingResult, ticketResult, seatsResult] = await Promise.all([
    checkOpeningHours({ items: withTravel, startHour, endHour }),
    checkTicketAvailability({ items: activityCandidates }),
    checkRestaurantSeats({ restaurants: restaurantCandidates, peopleCount }),
  ]);

  const openIds = new Set(openingResult.data.map((item) => item.id));
  const ticketIds = new Set(ticketResult.data.map((item) => item.id));
  const seatIds = new Set(seatsResult.data.map((item) => item.id));

  const availableActivities = activityCandidates
    .filter((item) => openIds.has(item.id) && ticketIds.has(item.id))
    .sort((a, b) => (
      a.travel.avgMinutes + a.travel.balanceGap + (a.weatherFit?.score || 0)
    ) - (
      b.travel.avgMinutes + b.travel.balanceGap + (b.weatherFit?.score || 0)
    ));
  const availableRestaurants = restaurantCandidates
    .filter((item) => openIds.has(item.id) && seatIds.has(item.id))
    .sort((a, b) => (a.priceValue + a.travel.avgMinutes) - (b.priceValue + b.travel.avgMinutes));

  const toolTrace = [
    weatherResult.log,
    poiResult.log,
    restaurantResult.log,
    travelResult.log,
    openingResult.log,
    ticketResult.log,
    seatsResult.log,
  ];
  const targetArea = pickBalancedArea(withTravel);
  const meetingPointAnalysis = buildMeetingPointAnalysis(withTravel, originLocations);

  return {
    parsed,
    originLocations,
    budgetPerPerson,
    peopleCount,
    maxBudget,
    targetCity,
    district,
    withTravel,
    activityCandidates,
    restaurantCandidates,
    availableActivities,
    availableRestaurants,
    toolTrace,
    targetArea,
    meetingPointAnalysis,
    weather,
  };
}

function getAreaTravelMap(items) {
  const map = new Map();
  items.forEach((item) => {
    if (item.area && item.travel && !map.has(item.area)) {
      map.set(item.area, item.travel);
    }
  });
  return map;
}

function findMatchingCandidate(step, candidates) {
  const text = `${step.title || ""} ${step.desc || ""} ${step.location || ""} ${(step.tags || []).join(" ")}`;
  const stepTitle = step.title || "";
  return candidates.find((item) => {
    if (!item.title || !stepTitle) return false;
    return text.includes(item.title) || item.title.includes(stepTitle);
  }) || null;
}

function inferStepArea(step, candidates, fallbackArea = "") {
  const text = `${step.title || ""} ${step.desc || ""} ${step.location || ""} ${(step.tags || []).join(" ")}`;
  const directMatch = findMatchingCandidate(step, candidates);
  if (directMatch?.area) return directMatch.area;

  const rules = [
    { area: "人民广场", patterns: [/人民广场/, /上海博物馆/, /当代艺术馆/, /南京西路/, /福州路/] },
    { area: "南京东路", patterns: [/南京东路/, /南京路/, /云南南路/, /大壶春/, /新白鹿/] },
    { area: "豫园", patterns: [/豫园/, /城隍庙/, /湖心亭/, /方浜/] },
    { area: "陆家嘴", patterns: [/陆家嘴/, /世纪大道/, /张杨路/, /滨江/, /浦东/] },
  ];
  const matchedRule = rules.find((rule) => rule.patterns.some((pattern) => pattern.test(text)));
  return matchedRule?.area || fallbackArea;
}

function buildRecommendationReasons(evidence, mode = "hybrid") {
  const { parsed, originLocations, targetArea, targetCity, district, budgetPerPerson, maxBudget, weather } = evidence;
  const reasons = [];

  if (mode === "hybrid") {
    reasons.push("DeepSeek 负责完整时间排布，Mock 工具链负责校验中间点、通勤、营业时间、票务和余座。");
  }

  if (originLocations.length >= 2) {
    reasons.push(`已按 ${originLocations.map((item) => item.name).join(" / ")} 的地铁通勤做中间点评估，当前最均衡候选为 ${targetArea || targetCity}。`);
  } else {
    reasons.push(`已优先校验 ${targetCity}${district || ""} 附近地铁可达地点。`);
  }

  reasons.push(
    parsed.budgetDefaulted
      ? `用户未设置预算，已默认人均 ¥${budgetPerPerson}，规划时按总预算约 ¥${maxBudget} 控制。`
      : `预算约束控制在 ¥${maxBudget} 内。`
  );

  if (parsed.softConstraints?.length) {
    reasons.push(`已纳入软需求：${parsed.softConstraints.map((item) => item.text).join("、")}。`);
  }

  if (weather) {
    reasons.push(`已结合天气：${weather.current.condition} ${weather.current.temperature}°C，${weather.advice}`);
  }

  return reasons;
}

function enrichStepsWithTravel(steps, evidence) {
  const areaTravelMap = getAreaTravelMap(evidence.withTravel);
  const fallbackArea = evidence.meetingPointAnalysis?.selectedArea || evidence.targetArea || "";

  return (steps || []).map((step) => {
    const matchedCandidate = findMatchingCandidate(step, evidence.withTravel);
    const area = inferStepArea(step, evidence.withTravel, fallbackArea);
    const travel = areaTravelMap.get(area) || null;
    const travelTag = travel ? `双边地铁约${travel.avgMinutes}分钟` : null;
    const weatherTag = matchedCandidate?.weatherFit?.tag || "";
    const tags = [...new Set([...(step.tags || []), travelTag, weatherTag].filter(Boolean))];

    return {
      ...step,
      tags,
      toolMeta: {
        ...(step.toolMeta || {}),
        area,
        travel,
        weatherFit: matchedCandidate?.weatherFit || step.toolMeta?.weatherFit,
      },
    };
  });
}

export async function enrichPlanWithMockTools(plan, params) {
  const evidence = await collectPlanningEvidence(params);
  if (!evidence) return plan;

  const subtitle = plan.subtitle?.includes("工具链")
    ? plan.subtitle
    : `${plan.subtitle || ""} · 工具链验证`;

  return {
    ...plan,
    subtitle,
    steps: enrichStepsWithTravel(plan.steps, evidence),
    toolTrace: evidence.toolTrace,
    recommendationReasons: [
      ...buildRecommendationReasons(evidence, "hybrid"),
      ...(plan.recommendationReasons || []),
    ],
    weather: evidence.weather,
    targetArea: evidence.targetArea,
    meetingPointAnalysis: evidence.meetingPointAnalysis,
    _params: {
      ...params,
      city: evidence.targetCity,
      district: params.district || evidence.parsed.location?.district || "",
      street: params.street || evidence.parsed.location?.street || "",
    },
  };
}

function toStep(item, startMinutes, categoryOverride = "") {
  const endMinutes = startMinutes + item.duration;
  const travelTag = item.travel ? `双边地铁约${item.travel.avgMinutes}分钟` : "地铁可达";
  const status = item.category === "餐饮"
    ? (item.queueMinutes > 0 ? "queued" : "book")
    : (item.priceValue > 0 ? "book" : "ready");
  const action = item.category === "餐饮"
    ? (item.queueMinutes > 0 ? `可预约/排队约${item.queueMinutes}分钟` : "建议提前预约")
    : (item.priceValue > 0 ? "建议提前购票" : "直接前往");

  return {
    id: item.id,
    time: fmt(startMinutes),
    endTime: fmt(endMinutes),
    category: categoryOverride || item.category,
    title: item.title,
    desc: item.travel
      ? `${item.desc}；双方平均地铁约${item.travel.avgMinutes}分钟`
      : item.desc,
    location: item.location,
    price: item.price,
    tags: [...new Set([...(item.tags || []), travelTag])],
    status,
    action,
    image: item.image,
    toolMeta: {
      area: item.area,
      travel: item.travel,
      priceValue: item.priceValue,
      weatherFit: item.weatherFit,
    },
  };
}

function chooseRoute({ activities, restaurants, startHour, endHour }) {
  const route = [];
  const totalMinutes = (endHour - startHour) * 60;
  const longPlan = totalMinutes >= 300;
  const lunchTime = startHour <= 13;
  const dinnerTime = endHour >= 18;
  const restaurant = restaurants[0];
  const activityPool = activities.filter((item) => item.category !== "餐饮");

  if (lunchTime && restaurant) route.push({ item: restaurant, category: "午餐" });
  if (activityPool[0]) route.push({ item: activityPool[0] });
  if (activityPool[1]) route.push({ item: activityPool[1] });
  if (!lunchTime && dinnerTime && restaurant) route.push({ item: restaurant, category: "晚餐" });
  if (longPlan && activityPool[2]) route.push({ item: activityPool[2] });

  return route.slice(0, 5);
}

export async function generateAgentPlan({
  province,
  city,
  district,
  budgetKey,
  budgetMax,
  startHour,
  endHour,
  people,
  scenes,
  useAI,
  agentGoal,
}) {
  const parsed = agentGoal?.parsed;
  if (!parsed) return null;

  const originLocations = parsed.originLocations || [];
  const peopleCount = parsed.peopleCount || inferPeopleCount(people);
  const scene = scenes?.[0] || parsed.scene || "friends";
  const maxBudget = Number(budgetMax) || parsed.budgetMax || BUDGET_MAX[budgetKey] || 500;
  const budgetPerPerson = inferBudgetPerPerson(parsed, maxBudget, peopleCount);

  if (!city && !parsed.location?.city) return null;
  const targetCity = city || parsed.location.city;

  const [weatherResult, poiResult, restaurantResult] = await Promise.all([
    getWeatherForecast({ city: targetCity }),
    searchPOI({ city: targetCity, scene, softConstraints: parsed.softConstraints }),
    searchRestaurants({ city: targetCity, budgetPerPerson }),
  ]);
  const weather = weatherResult.data;

  const allCandidates = [...poiResult.data, ...restaurantResult.data];
  if (!allCandidates.length) return null;

  const travelResult = await estimateTravelTime({
    originLocations,
    candidates: allCandidates,
  });
  const withTravel = applyWeatherPreference(travelResult.data, weather);
  const activityCandidates = withTravel.filter((item) => item.category !== "餐饮");
  const restaurantCandidates = withTravel.filter((item) => item.category === "餐饮");

  const [openingResult, ticketResult, seatsResult] = await Promise.all([
    checkOpeningHours({ items: withTravel, startHour, endHour }),
    checkTicketAvailability({ items: activityCandidates }),
    checkRestaurantSeats({ restaurants: restaurantCandidates, peopleCount }),
  ]);

  const openIds = new Set(openingResult.data.map((item) => item.id));
  const ticketIds = new Set(ticketResult.data.map((item) => item.id));
  const seatIds = new Set(seatsResult.data.map((item) => item.id));

  const availableActivities = activityCandidates
    .filter((item) => openIds.has(item.id) && ticketIds.has(item.id))
    .sort((a, b) => (
      a.travel.avgMinutes + a.travel.balanceGap + (a.weatherFit?.score || 0)
    ) - (
      b.travel.avgMinutes + b.travel.balanceGap + (b.weatherFit?.score || 0)
    ));
  const availableRestaurants = restaurantCandidates
    .filter((item) => openIds.has(item.id) && seatIds.has(item.id))
    .sort((a, b) => (a.priceValue + a.travel.avgMinutes) - (b.priceValue + b.travel.avgMinutes));

  const route = chooseRoute({
    activities: availableActivities,
    restaurants: availableRestaurants,
    startHour,
    endHour,
  });
  if (!route.length) return null;

  let current = toMinutes(startHour);
  let spent = 0;
  const steps = route.map(({ item, category }) => {
    const step = toStep(item, current, category);
    current += item.duration + 15;
    spent += item.priceValue * peopleCount;
    return step;
  });

  const toolTrace = [
    weatherResult.log,
    poiResult.log,
    restaurantResult.log,
    travelResult.log,
    openingResult.log,
    ticketResult.log,
    seatsResult.log,
  ];
  const targetArea = pickBalancedArea(withTravel);
  const meetingPointAnalysis = buildMeetingPointAnalysis(withTravel, originLocations);
  const recommendationReasons = [
    originLocations.length >= 2
      ? `已按 ${originLocations.map((item) => item.name).join(" / ")} 的地铁通勤平衡选择 ${targetArea || targetCity}`
      : `已优先选择 ${targetCity}${district || ""} 附近地铁可达地点`,
    parsed.budgetDefaulted
      ? `用户未设置预算，已默认人均 ¥${budgetPerPerson}，总预算约 ¥${maxBudget}`
      : `预算约束控制在 ¥${maxBudget} 内`,
    parsed.softConstraints?.length
      ? `已纳入软需求：${parsed.softConstraints.map((item) => item.text).join("、")}`
      : "已按时间、地理与可预约状态筛选候选地点",
    `已结合天气：${weather.current.condition} ${weather.current.temperature}°C，${weather.advice}`,
  ];

  return {
    title: `${targetCity}·Agent 可执行方案`,
    displayTitle: buildFallbackDisplayTitle(scene, parsed.softConstraints),
    subtitle: `${people} · ${startHour}:00-${endHour}:00 · Mock 工具链规划`,
    duration: `${Math.max(2, endHour - startHour)}小时`,
    people,
    budget: `约¥${spent || Math.min(maxBudget, budgetPerPerson * peopleCount)}`,
    steps,
    toolTrace,
    recommendationReasons,
    weather,
    targetArea,
    meetingPointAnalysis,
    _params: {
      province,
      city: targetCity,
      district,
      street: parsed.location?.street || "",
      budgetKey,
      budgetMax: maxBudget,
      startHour,
      endHour,
      people,
      scenes,
      useAI,
      agentGoal,
    },
  };
}
