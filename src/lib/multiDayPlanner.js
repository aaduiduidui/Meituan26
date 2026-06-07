import { ACTIVITIES } from "@/data/activities";
import { filterByCity } from "@/lib/cityUtils";
import { generatePlanWithAI } from "@/lib/deepseek";
import { replaceInvalidSteps, validateStepsCity } from "@/lib/poiCandidates";
import { enrichPlanWithMockTools } from "@/lib/agentPlanner";

const DAY_LABELS = ["周六", "周日", "周一", "周二", "周三", "周四", "周五"];
const PRICE = { free: 0, low: 50, medium: 130, high: 280 };

const fmt = (h) => {
  const H = Math.floor(h);
  const M = Math.round((h - H) * 60);
  return `${String(H).padStart(2, "0")}:${String(M).padStart(2, "0")}`;
};

function extractAreas(steps = []) {
  const areas = new Set();
  for (const step of steps) {
    const location = step.location || "";
    const match = location.match(/([\u4e00-\u9fa5]{2,8})(?:区|县|景区|街|路)/);
    if (match?.[1]) areas.add(match[1]);
  }
  return Array.from(areas);
}

function buildLocalDaySteps(city, scene, budgetMax, startHour, endHour, usedIds = new Set()) {
  const pool = filterByCity(ACTIVITIES, city).filter(
    (item) => !usedIds.has(item.id) &&
      (!scene || item.suitableFor.includes(scene)) &&
      (PRICE[item.priceLevel] || 0) <= budgetMax
  );

  if (!pool.length) return [];

  const steps = [];
  let hour = startHour;
  const mealTarget = Math.floor((startHour + endHour) / 2);

  while (hour < endHour && steps.length < 4) {
    const isMeal = Math.abs(hour - mealTarget) <= 1 && steps.length > 0;
    const cats = isMeal ? ["餐饮"] : ["户外", "休闲", "文化"];
    const slot = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
    const opts = pool.filter(
      (item) => cats.includes(item.category) &&
        item.timeSlot === slot &&
        item.duration / 60 <= endHour - hour &&
        !steps.some((step) => step.id === item.id)
    );

    if (!opts.length) {
      hour += 0.5;
      continue;
    }

    const pick = opts[steps.length % opts.length];
    const durationHours = pick.duration / 60;
    steps.push({
      ...pick,
      category: pick.category === "餐饮" ? "晚餐" : pick.category,
      time: fmt(hour),
      endTime: fmt(hour + durationHours),
      status: pick.priceLevel === "free" ? "ready" : "book",
      action: pick.priceLevel === "free" ? "直接前往" : "建议提前预约",
      price: pick.priceText,
    });
    usedIds.add(pick.id);
    hour += durationHours + 0.5;
  }

  return steps;
}

async function generateSingleDay(params, dayContext) {
  const dayParams = {
    ...params,
    startHour: dayContext.startHour,
    endHour: dayContext.endHour,
    dayContext,
  };

  try {
    const aiPlan = await generatePlanWithAI(dayParams);
    if (aiPlan?.steps?.length) {
      let plan = aiPlan;
      if (params.agentGoal?.parsed) {
        try {
          plan = await enrichPlanWithMockTools(
            { ...aiPlan, _params: { ...params, startHour: dayContext.startHour, endHour: dayContext.endHour } },
            { ...params, startHour: dayContext.startHour, endHour: dayContext.endHour }
          );
        } catch (error) {
          console.warn("多日单天增强失败:", error.message);
        }
      }
      return plan;
    }
  } catch (error) {
    console.warn(`第 ${dayContext.dayIndex} 天 AI 规划失败:`, error.message);
  }

  const usedIds = new Set(dayContext.excludeIds || []);
  const localSteps = buildLocalDaySteps(
    params.city,
    params.scene || params.scenes?.[0],
    params.budgetMax,
    dayContext.startHour,
    dayContext.endHour,
    usedIds
  );

  if (!localSteps.length) return null;

  return {
    title: `${params.city}·第${dayContext.dayIndex}天`,
    displayTitle: dayContext.dayIndex === 1 ? "湖边小聚" : "慢游续篇",
    subtitle: `${params.people} · ${dayContext.label} · 本地智能匹配`,
    duration: `${dayContext.endHour - dayContext.startHour}小时`,
    people: params.people,
    budget: `¥${params.budgetMin}-${params.budgetMax}`,
    steps: localSteps,
  };
}

export async function generateMultiDayPlan(params) {
  const dayCount = Number(params.dayCount) || Number(params.agentGoal?.parsed?.dayCount) || 2;
  if (dayCount < 2) return null;

  const startHour = 9;
  const endHour = 21;
  const days = [];
  const allSteps = [];
  const usedTitles = new Set();
  const usedIds = new Set();
  let previousAreas = [];

  for (let dayIndex = 1; dayIndex <= dayCount; dayIndex += 1) {
    const label = DAY_LABELS[dayIndex - 1] || `第${dayIndex}天`;
    const dayPlan = await generateSingleDay(params, {
      dayIndex,
      dayCount,
      label,
      startHour,
      endHour,
      previousDayTitles: Array.from(usedTitles),
      previousDayAreas: previousAreas,
      excludeIds: Array.from(usedIds),
    });

    if (!dayPlan?.steps?.length) continue;

    let steps = replaceInvalidSteps(dayPlan.steps, params.city);
    const validation = validateStepsCity(steps, params.city);
    if (!validation.allValid) {
      steps = validation.valid;
    }

    steps = steps.map((step, index) => ({
      ...step,
      dayIndex,
      dayLabel: label,
      id: step.id || `day${dayIndex}-step${index}`,
    }));

    for (const step of steps) {
      usedTitles.add(step.title);
      if (step.id) usedIds.add(step.id);
    }
    previousAreas = extractAreas(steps);

    days.push({
      dayIndex,
      label,
      steps,
    });
    allSteps.push(...steps);
  }

  if (!allSteps.length) return null;

  return {
    title: `${params.city}·${dayCount}天行程`,
    displayTitle: days[0]?.steps?.[0]?.title ? "西湖小聚" : "周末小聚",
    subtitle: `为${params.people}设计的${dayCount}天精选方案，${startHour}:00-${endHour}:00，约${(endHour - startHour) * dayCount}小时`,
    duration: `${dayCount}天`,
    people: params.people,
    budget: `¥${params.budgetMin}-${params.budgetMax}`,
    dayCount,
    days,
    steps: allSteps,
    recommendationReasons: [
      `已按${dayCount}天拆分规划，每天独立安排且锁定在${params.city}市内`,
    ],
    _params: { ...params, dayCount, startHour, endHour },
  };
}
