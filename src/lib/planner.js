
import { ACTIVITIES } from "@/data/activities";
import { enrichPlanWithMockTools, generateAgentPlan } from "@/lib/agentPlanner";
import { filterByCity } from "@/lib/cityUtils";
import { generatePlanWithAI, regenerateStepWithAI } from "@/lib/deepseek";
import { generateMultiDayPlan } from "@/lib/multiDayPlanner";
import { getWeatherForecast } from "@/mock/localLifeTools";

const BUDGET = { low: [0, 200], medium: [200, 500], high: [500, 1000], luxury: [1000, 99999] };
const PRICE = { free: 0, low: 50, medium: 130, high: 280 };
const SCENE_NAME = { family: "亲子", friends: "聚会", couple: "约会", solo: "独处" };
const DISPLAY_TITLE = { family: "暖心小游", friends: "今日小聚", couple: "晚风微醺", solo: "自在慢游" };

const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmt = (h) => { const H = Math.floor(h); const M = Math.round((h - H) * 60); return `${String(H).padStart(2, "0")}:${String(M).padStart(2, "0")}`; };
const normalizeTitle = (title = "") => title.trim().toLowerCase();

function isPureTransportStep(step = {}) {
  const title = step.title || "";
  const desc = step.desc || "";
  const text = `${title} ${desc}`;
  return step.category === "交通"
    || /^(从|前往|返回|返程|到达)|返回地铁站|前往地铁站|交通路线|返程路线/.test(title)
    || /(乘坐|换乘|搭乘).*(地铁|公交)|从.+(?:前往|到达|返回)|返回.+(?:校区|酒店|住处|地铁站)/.test(text);
}

function inferStepArea(step = {}) {
  const text = `${step.location || ""} ${step.title || ""} ${step.desc || ""}`;
  const districtMatch = text.match(/([\u4e00-\u9fa5]{2,8}(?:区|县|镇|街道|景区))/);
  if (districtMatch?.[1]) return districtMatch[1];
  const roadMatch = text.match(/([\u4e00-\u9fa5]{2,8}(?:路|街|巷|公园|商圈))/);
  return roadMatch?.[1] || "";
}

function isNearbyActivity(activity, targetStep) {
  const targetArea = inferStepArea(targetStep);
  if (!targetArea) return false;
  const areaKey = targetArea.replace(/区|县|镇|街道|景区$/, "");
  const activityText = `${activity.location || ""} ${activity.title || ""} ${activity.desc || ""}`;
  return activityText.includes(targetArea) || activityText.includes(areaKey);
}

function escapeRegExp(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildLocationAliases(step = {}) {
  const title = String(step.title || "").trim();
  const aliases = [
    title,
    title.replace(/[（(].*?[）)]/g, ""),
    step.location,
    inferStepArea(step),
  ].filter((value) => String(value || "").trim().length >= 2);

  return Array.from(new Set(aliases.map((value) => String(value).trim())));
}

function replaceTextAliases(text = "", aliases = [], replacement = "") {
  if (!text || !replacement) return text;
  return aliases.reduce((current, alias) => (
    current.replace(new RegExp(escapeRegExp(alias), "g"), replacement)
  ), text);
}

function syncAdjacentPlaceReferences(steps, stepIndex, oldStep, newStep) {
  const aliases = buildLocationAliases(oldStep);
  const replacement = newStep.title || inferStepArea(newStep) || newStep.location;
  if (!aliases.length || !replacement) return steps;

  return steps.map((step, index) => {
    if (Math.abs(index - stepIndex) !== 1) return step;

    return {
      ...step,
      title: replaceTextAliases(step.title, aliases, replacement),
      desc: replaceTextAliases(step.desc, aliases, replacement),
      location: replaceTextAliases(step.location, aliases, replacement),
      action: replaceTextAliases(step.action, aliases, replacement),
      tags: (step.tags || []).map((tag) => replaceTextAliases(tag, aliases, replacement)),
    };
  });
}

function preserveReplacementAuxiliary(newStep, oldStep) {
  const aliases = buildLocationAliases(oldStep);
  const replacement = newStep.title || inferStepArea(newStep) || newStep.location;
  const replaceAuxText = (value) => replaceTextAliases(value, aliases, replacement);
  const oldAction = oldStep.action || "";
  const shouldKeepOldAction = /(从|步行|地铁|公交|打车|驾车|骑行|分钟|可达|前往|到达)/.test(oldAction);

  return {
    ...newStep,
    toolMeta: oldStep.toolMeta || newStep.toolMeta,
    status: oldStep.status || newStep.status,
    action: shouldKeepOldAction
      ? replaceAuxText(oldAction)
      : newStep.action || oldAction,
    tags: [
      ...new Set([
        ...(newStep.tags || []),
        ...(oldStep.tags || []).filter((tag) => /(地铁|公交|打车|驾车|步行|分钟|可达|天气|通勤)/.test(tag)),
      ].map(replaceAuxText)),
    ],
  };
}

function rebuildDaysFromFlatSteps(plan, steps) {
  if (!plan.days?.length) return null;

  let cursor = 0;
  return plan.days.map((day) => {
    const count = day.steps?.length || 0;
    const nextSteps = steps.slice(cursor, cursor + count).map((step) => ({
      ...step,
      dayIndex: step.dayIndex ?? day.dayIndex,
      dayLabel: step.dayLabel ?? day.label,
    }));
    cursor += count;
    return {
      ...day,
      steps: nextSteps,
    };
  });
}

function dedupeSteps(steps = []) {
  const seen = new Set();
  return steps.filter((step) => {
    const key = normalizeTitle(step.title);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizePlan(plan, params) {
  return {
    ...plan,
    steps: dedupeSteps(plan.steps || []),
    _params: params,
  };
}

function replacePlanStep(plan, stepIndex, newStep) {
  const newSteps = [...(plan.steps || [])];
  const currentStep = newSteps[stepIndex] || {};
  const mergedStep = preserveReplacementAuxiliary(newStep, currentStep);
  const replacementStep = {
    ...mergedStep,
    dayIndex: currentStep.dayIndex ?? mergedStep.dayIndex,
    dayLabel: currentStep.dayLabel ?? mergedStep.dayLabel,
  };
  newSteps[stepIndex] = replacementStep;
  const syncedSteps = syncAdjacentPlaceReferences(newSteps, stepIndex, currentStep, replacementStep);

  if (!plan.days?.length) {
    return {
      ...plan,
      steps: syncedSteps,
    };
  }

  const newDays = rebuildDaysFromFlatSteps(plan, syncedSteps);

  return {
    ...plan,
    steps: syncedSteps,
    days: newDays,
  };
}

function isWeatherDifficult(weather) {
  const rainRisk = Number(weather?.rainRisk) || 0;
  const temperature = Number(weather?.current?.temperature) || 22;
  return rainRisk >= 60 || temperature >= 30 || temperature <= 8;
}

function isIndoorActivity(activity) {
  return /室内|展览|博物馆|咖啡|餐饮|书店|桌游|商场/.test(`${activity.category || ""} ${(activity.tags || []).join(" ")} ${activity.desc || ""}`);
}

function isOutdoorActivity(activity) {
  return /户外|公园|散步|夜景|湖景|海景|游船|步行|江景/.test(`${activity.category || ""} ${(activity.tags || []).join(" ")} ${activity.desc || ""}`);
}

function sortByWeatherFit(items = [], weather) {
  if (!weather) return items;
  const difficult = isWeatherDifficult(weather);

  return [...items].sort((a, b) => {
    const score = (item) => {
      if (difficult && isIndoorActivity(item)) return -2;
      if (difficult && isOutdoorActivity(item)) return 2;
      if (!difficult && isOutdoorActivity(item)) return -1;
      return 0;
    };
    return score(a) - score(b);
  });
}

async function attachWeatherContext(plan, city, params) {
  if (!plan) return null;
  const targetCity = city || params?.city || params?.agentGoal?.parsed?.location?.city || plan._params?.city;
  if (plan.weather || !targetCity) return normalizePlan(plan, params);

  try {
    const weatherResult = await getWeatherForecast({ city: targetCity });
    const weather = weatherResult.data;
    return normalizePlan({
      ...plan,
      weather,
      toolTrace: [weatherResult.log, ...(plan.toolTrace || [])],
      recommendationReasons: [
        `已结合天气：${weather.current.condition} ${weather.current.temperature}°C，${weather.advice}`,
        ...(plan.recommendationReasons || []),
      ],
    }, params);
  } catch (error) {
    console.warn("天气工具调用失败，返回原方案:", error.message);
    return normalizePlan(plan, params);
  }
}

/**
 * 生成行程规划（优先使用 AI，失败时回退到本地算法）
 */
export async function generatePlan({ province, city, district, street, budgetKey, budgetMin = null, budgetMax = null, startHour, endHour, people, scenes, useAI = true, agentGoal = null }) {
  const [minB, maxB] = BUDGET[budgetKey] || [0, 500];
  const explicitBudgetMin = Number(budgetMin) || null;
  const parsedBudgetMax = Number(agentGoal?.parsed?.budgetMax) || null;
  const explicitBudgetMax = Number(budgetMax) || null;
  const resolvedBudgetMin = explicitBudgetMin || minB || 0;
  const resolvedBudgetMax = explicitBudgetMax || parsedBudgetMax || maxB;
  const dayCount = Number(agentGoal?.parsed?.dayCount) || 1;
  const params = { province, city, district, street, budgetKey, budgetMin: resolvedBudgetMin, budgetMax: resolvedBudgetMax, startHour, endHour, people, scenes, useAI, agentGoal, dayCount };

  if (dayCount >= 2 && useAI && province && city) {
    try {
      const multiDayPlan = await generateMultiDayPlan(params);
      if (multiDayPlan?.steps?.length) {
        return attachWeatherContext(multiDayPlan, city, params);
      }
    } catch (error) {
      console.warn("多日规划失败，回退单日规划:", error.message);
    }
  }

  // 如果启用 AI 且有完整的地址信息，优先调用 DeepSeek
  if (useAI && province && city) {
    try {
      const aiPlan = await generatePlanWithAI({
        province,
        city,
        district: district || "",
        street: street || "",
        scene: scenes?.[0] || "friends",
        budgetMin: resolvedBudgetMin,
        budgetMax: resolvedBudgetMax,
        startHour,
        endHour,
        people,
        agentGoal
      });
      
      if (aiPlan && aiPlan.steps && aiPlan.steps.length > 0) {
        // 保存原始参数以便后续重新生成
        const normalizedPlan = normalizePlan(aiPlan, params);
        if (normalizedPlan.steps.length > 0) {
          if (agentGoal?.parsed) {
            try {
              const enrichedPlan = await enrichPlanWithMockTools(normalizedPlan, params);
              return await attachWeatherContext(enrichedPlan, enrichedPlan._params?.city || city, enrichedPlan._params || params);
            } catch (error) {
              console.warn("Mock 工具链增强失败，返回 DeepSeek 原方案:", error.message);
            }
          }
          return await attachWeatherContext(normalizedPlan, city, params);
        }
      }
    } catch (error) {
      console.warn("AI 规划失败，使用本地回退:", error.message);
      // 继续执行本地算法作为回退
    }
  }

  if (agentGoal?.parsed) {
    try {
      const agentPlan = await generateAgentPlan(params);
      if (agentPlan?.steps?.length) {
        return normalizePlan(agentPlan, agentPlan._params || params);
      }
    } catch (error) {
      console.warn("Mock 工具链兜底规划失败，继续使用本地回退:", error.message);
    }
  }

  // 本地算法回退（原有逻辑）
  const hours = Math.max(2, endHour - startHour);
  
  let pool = filterByCity(ACTIVITIES, city).filter(
    (a) => !scenes?.length || scenes.some((s) => a.suitableFor.includes(s))
  );

  if (pool.length === 0) {
    console.warn(`本地活动池在 ${city} 无匹配结果，拒绝跨城回退`);
    return null;
  }
  
  let weather = null;
  try {
    weather = (await getWeatherForecast({ city })).data;
  } catch (error) {
    console.warn("天气工具调用失败，使用无天气排序:", error.message);
  }

  pool = sortByWeatherFit(
    pool.filter((a) => (PRICE[a.priceLevel] || 0) <= resolvedBudgetMax),
    weather
  );

  const steps = [];
  let h = startHour;
  let spent = 0;
  const mealTarget = Math.floor((startHour + endHour) / 2);

  while (h < endHour && steps.length < 5) {
    const isMeal = Math.abs(h - mealTarget) <= 1 && steps.length > 0;
    const cats = isMeal ? ["餐饮"] : ["户外", "休闲", "文化", "娱乐"];
    const slot = h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";

    const opts = pool.filter((a) => cats.includes(a.category) && a.timeSlot === slot && (PRICE[a.priceLevel] || 0) + spent <= resolvedBudgetMax && a.duration / 60 <= endHour - h && !steps.find((s) => s.id === a.id));
    if (!opts.length) { h += 0.5; continue; }

    const pick = rand(opts);
    const dur = pick.duration / 60;
    steps.push({
      ...pick,
      category: pick.category === "餐饮" ? "晚餐" : pick.category,
      time: fmt(h),
      endTime: fmt(h + dur),
      status: pick.priceLevel === "free" ? "ready" : "book",
      action: pick.priceLevel === "free" ? "直接前往" : "建议提前预约",
      price: pick.priceText,
    });
    h += dur + 0.5;
    spent += PRICE[pick.priceLevel] || 0;
  }

  if (!steps.length) return null;

  const plan = {
    title: `${city}·${SCENE_NAME[scenes?.[0]] || "定制"}行程`,
    displayTitle: DISPLAY_TITLE[scenes?.[0]] || "今日小游",
    subtitle: `${people} · ${startHour}:00-${endHour}:00 · ${useAI ? "AI智能规划" : "本地智能匹配"}`,
    duration: `${hours}小时`,
    people,
    budget: `¥${spent}-${Math.floor(spent * 1.2)}`,
    steps,
    _params: params
  };

  return attachWeatherContext(plan, city, params);
}

/**
 * 重新生成单个步骤
 */
export async function regenerateStep(plan, stepIndex, reason) {
  const params = plan._params;
  if (!params) {
    throw new Error("无法获取行程参数，无法重新生成");
  }

  const targetStep = plan.steps[stepIndex];
  if (isPureTransportStep(targetStep)) {
    throw new Error("交通卡片不支持单独替换");
  }

  // 如果启用 AI，优先使用 AI 重新生成
  if (params.useAI) {
    try {
      const newStep = await regenerateStepWithAI(
        {
          province: params.province,
          city: params.city,
          district: params.district,
          street: params.street,
          scene: params.scenes?.[0] || "friends",
          people: params.people,
          budgetMin: Number(params.budgetMin) || BUDGET[params.budgetKey]?.[0] || 0,
          budgetMax: Number(params.budgetMax) || Number(params.agentGoal?.parsed?.budgetMax) || BUDGET[params.budgetKey]?.[1] || 500,
          startHour: params.startHour,
          endHour: params.endHour,
          agentGoal: params.agentGoal
        },
        plan.steps,
        stepIndex,
        reason
      );
      
      return replacePlanStep(plan, stepIndex, newStep);
    } catch (error) {
      console.warn("AI 重新生成失败，使用本地回退:", error.message);
      // 继续执行本地回退
    }
  }

  // 本地算法回退：随机选择一个不同的活动
  const existingIds = new Set(plan.steps.map((s, i) => i !== stepIndex ? s.id : null).filter(Boolean));
  
  const cityPool = filterByCity(ACTIVITIES, params.city);
  const sameCategoryPool = cityPool.filter((a) =>
    !existingIds.has(a.id) &&
    a.category === (targetStep.category === "晚餐" ? "餐饮" : targetStep.category)
  );
  let pool = sameCategoryPool.filter((a) => isNearbyActivity(a, targetStep));

  if (pool.length === 0) {
    pool = sameCategoryPool;
  }

  if (pool.length === 0) {
    const scenePool = cityPool.filter((a) =>
      !existingIds.has(a.id) &&
      (!params.scenes?.length || params.scenes.some((s) => a.suitableFor.includes(s)))
    );
    pool = scenePool.filter((a) => isNearbyActivity(a, targetStep));
    if (pool.length === 0) pool = scenePool;
  }

  if (pool.length === 0) {
    throw new Error("找不到可替换的活动");
  }

  const pick = rand(pool);
  const newStep = {
    ...pick,
    category: pick.category === "餐饮" ? "晚餐" : pick.category,
    time: targetStep.time,
    endTime: targetStep.endTime,
    status: pick.priceLevel === "free" ? "ready" : "book",
    action: pick.priceLevel === "free" ? "直接前往" : "建议提前预约",
    price: pick.priceText,
  };

  return replacePlanStep(plan, stepIndex, newStep);
}
