import { requestDeepSeekChat } from "./deepseekClient.js";
import {
  formatCandidatesForPrompt,
  getCityPOICandidates,
  replaceInvalidSteps,
  validateStepsCity,
} from "@/lib/poiCandidates";

const compact = (items) => items.filter(Boolean).join("，");

function formatLocation(location = {}) {
  return compact([location.province, location.city, location.district, location.street]) || "未明确";
}

function formatOriginLocations(originLocations = []) {
  if (!originLocations.length) return "未明确";
  return originLocations.map((origin, index) => {
    const role = origin.role || `出发点${index + 1}`;
    const name = origin.name || formatLocation(origin);
    const area = compact([origin.province, origin.city, origin.district, origin.street]);
    const hint = origin.transportHint ? `，交通提示：${origin.transportHint}` : "";
    return `${role}：${name}${area ? `（${area}）` : ""}${hint}`;
  }).join("\n");
}

function formatSoftConstraints(softConstraints = []) {
  if (!softConstraints.length) return "未明确";
  return softConstraints
    .map((item) => `- ${item.text}${item.priority ? `（优先级：${item.priority}）` : ""}`)
    .join("\n");
}

function formatPeople(params, parsed = {}) {
  if (parsed.peopleCount) return `${parsed.peopleCount}人，表单人数：${params.people}`;
  return params.people || "未明确";
}

function formatAgentConstraintBlock(params) {
  const parsed = params.agentGoal?.parsed;
  if (!parsed) return "";

  const executionIntents = parsed.executionIntents || {};
  const budgetMax = params.budgetMax || parsed.budgetMax;
  const budgetMin = Number(params.budgetMin) ||0;
  const budgetRangeText = budgetMin >0 ? `¥${budgetMin}-¥${budgetMax}` : `¥${budgetMax}以内`;
  const budgetText = parsed.budgetDefaulted
    ? `用户未设置预算，已按人均¥${parsed.budgetPerPerson || 100} 默认，总预算约 ¥${budgetMax}`
    : `用户预算区间：${budgetRangeText}${parsed.budgetPerPerson ? `，人均约 ¥${parsed.budgetPerPerson}` : ""}`;
  const mealText = executionIntents.needsMeal
    ? `需要安排${executionIntents.mealType || "餐饮"}`
    : "未明确餐饮；如果时间覆盖午餐/晚餐/下午茶，请自然安排";
  const mobilityText = executionIntents.mobility || parsed.softConstraints?.find((item) => item.type === "transport")?.text || "";
  const locationStrategy = executionIntents.locationStrategy || parsed.softConstraints?.find((item) => item.type === "meeting_point")?.text || "";

  return `

用户自然语言原文：
${params.agentGoal.rawText || "无"}

结构化解析约束：
- 目标地点：${formatLocation(parsed.location)}
- 多个出发点：
${formatOriginLocations(parsed.originLocations)}
- 时间窗口：${parsed.time ? `${parsed.time.startHour}:00-${parsed.time.endHour}:00` : `${params.startHour}:00-${params.endHour}:00`}
- 人数/人群：${formatPeople(params, parsed)}
- 场景：${getSceneName(parsed.scene || params.scene)}
- 预算：${budgetText}
- 餐饮：${mealText}
- 出行方式：${mobilityText || "未明确"}
- 位置策略：${locationStrategy || "未明确"}
- 软需求：
${formatSoftConstraints(parsed.softConstraints)}

规划时必须遵守：
1. 如果存在多个出发点，不能只围绕某一个人的位置规划；应选择双方都相对方便的中间区域或换乘友好区域。
2. 如果用户提到地铁出行，优先选择地铁可达、步行接驳合理的真实地点，避免跨区来回折返。
3. 如果用户要求"中间""不要太远""别太远"，每个主要地点都应围绕同一片目标区域展开。
4. 如果用户未设置预算，按默认预算执行，不要推荐明显超出预算的高消费项目。
5. 必须尽量覆盖完整时间窗口；如果窗口超过5 小时，安排 4-7 个步骤，并加入餐饮、休息、夜间轻量活动或交通缓冲，不能无故提前 2小时以上结束。
6. 不要因为区县为空就让用户补充；多出发点场景应主动推断中间活动区域。
7. 绝对禁止推荐目标城市以外的场所；不得使用其他城市的知名地标充数。`;
}

function formatDayContextBlock(dayContext = {}) {
  if (!dayContext?.dayIndex) return "";

  const previousTitles = dayContext.previousDayTitles?.length
    ? dayContext.previousDayTitles.join("、")
    : "无";
  const previousAreas = dayContext.previousDayAreas?.length
    ? dayContext.previousDayAreas.join("、")
    : "无";

  return `

多日行程约束（第${dayContext.dayIndex}/${dayContext.dayCount} 天，${dayContext.label || `Day ${dayContext.dayIndex}`}）：
- 本日时间窗口：${dayContext.startHour ??9}:00 - ${dayContext.endHour ?? 21}:00
- 前一天已去地点：${previousTitles}
- 前一天主要区域：${previousAreas}
- 本日要求：仍在同一城市内规划，避免重复前一天地点，地理区域尽量连贯`;
}

function normalizePlanSteps(plan, city, candidates) {
  if (!plan?.steps?.length) return plan;

  let steps = plan.steps.map((step, index) => ({
    ...step,
    category: isTransportLikeStep(step) ? "交通" : step.category,
    id: step.id || `step-${index}`,status: step.status || "ready",
    action: step.action || "建议提前预约",
    image: step.image || `https://nocode.meituan.com/photo/search?keyword=${encodeURIComponent(step.title)}&width=400&height=300`,}));

  const validation = validateStepsCity(steps, city);
  if (!validation.allValid) {
    console.warn(`检测到 ${validation.invalid.length} 个跨城步骤，正在替换为${city}候选`);
    steps = replaceInvalidSteps(steps, city, candidates);
  }

  return { ...plan, steps };
}

function isTransportLikeStep(step = {}) {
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

function formatNeighborStep(step, label) {
  if (!step) return `${label}：无`;
  return `${label}：${step.time || ""}-${step.endTime || ""} ${step.title || ""}（${step.location || "地址未明"}）`;
}

/**
 * 调用 DeepSeek API 生成行程规划
 */
export async function generatePlanWithAI(params) {
  const locationStr = `${params.province}${params.city}${params.district}${params.street || ""}`;
  const agentConstraintBlock = formatAgentConstraintBlock(params);
  const dayContextBlock = formatDayContextBlock(params.dayContext);
  const dayCount = params.dayContext?.dayCount || params.agentGoal?.parsed?.dayCount || 1;
  const candidates = getCityPOICandidates(params.city, params.scene, params.budgetMax);
  const candidateBlock = formatCandidatesForPrompt(candidates, params.city);
  const isMultiDay = dayCount >= 2;
  
  const systemPrompt = `你是一个专业的本地生活规划师，精通中国各地的特色活动、餐厅、景点和文化场所。
请根据用户提供的地理位置、预算、时间和出行场景，生成一个详细的${isMultiDay ? "单日（多日行程中的其中一天）" : "半日/一日"}行程规划。

要求：
1. 推荐的活动必须是真实存在的场所（餐厅、咖啡馆、公园、博物馆、商场等）
2. 所有推荐必须位于用户指定的目标城市内，严禁推荐其他城市场所
3. 若提供了候选 POI 列表，必须优先从候选中选择或围绕候选扩展，不得编造外地地标
4. 要考虑地理位置的合理性，避免让用户在不同区域之间来回奔波
5. 每个活动需包含：名称、类型、简短描述、预估人均消费、建议停留时长
6. 根据时间自动安排餐饮（午餐/晚餐/下午茶）
7. 预算分配要合理，不要全部花在同一个地方
8. 同一个场所不得重复出现，餐饮和活动也不能安排同一家店两次
9. 需要充分使用用户自然语言解析出的出发点、软需求、交通方式、位置策略和默认预算
10. displayTitle 是展示在页面顶部的短标题，必须由你创作：2-6 个中文字符为佳，最多 8 个字；可以诗意，但不要堆砌城市、区县、人数、时间、预算；不要包含"行程/方案/半日/下午/晚上"等说明词；不要使用冒号。示例：朝阳暖游、湖边小聚、晚风漫步、亲子慢游、海边微醺。

输出格式必须是严格的 JSON，格式如下：
{
  "title": "行程标题（包含城市名）",
  "displayTitle": "页面展示短标题（2-8字，诗意，不堆信息）",
  "subtitle": "简短描述（包含人数和时间段）",
  "duration": "总时长",
  "people": "人数",
  "budget": "预算范围",
  "steps": [
    {
      "id": "唯一标识",
      "time": "开始时间（如14:00）",
      "endTime": "结束时间（如 16:00）",
      "category": "活动类型（如 户外/餐饮/文化/休闲）",
      "title": "场所名称",
      "desc": "简短描述（20-30字）",
      "location": "具体地址",
      "price": "价格信息（如 ¥80/人 或 免费）",
      "tags": ["标签1", "标签2"],
      "status": "ready/book/booked/queued",
      "action": "操作建议",
      "image": "图片URL（使用 https://nocode.meituan.com/photo/search?keyword=关键词&width=400&height=300 格式）"
    }
  ]
}`;

  const userPrompt = `请为我规划一个行程：
- 地点：${locationStr}
- 场景：${getSceneName(params.scene)}
- 预算：¥${params.budgetMin}-${params.budgetMax}
- 时间：${params.startHour}:00 - ${params.endHour}:00（共${params.endHour - params.startHour}小时）
- 人数：${params.people}
- 目标城市：${params.city}（所有步骤必须在此城市内）
${agentConstraintBlock}
${dayContextBlock}

${params.city}候选 POI（优先参考）：
${candidateBlock}

请确保推荐的活动都在${params.city}市内，且地理位置相对集中，避免交通时间浪费。输出 steps 的最后一个 endTime 应尽量接近 ${params.endHour}:00。`;

  try {
    const response = await requestDeepSeekChat(
      {
        model: "deepseek-chat",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.4,
        max_tokens: 2800
      },
      { timeout: 30000 }
    );

    const content = response.data.choices[0].message.content;
    // 提取 JSON 部分（防止 AI 返回 markdown格式）
    const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/({[\s\S]*})/);
    const jsonStr = jsonMatch ? jsonMatch[1] : content;
    const plan = JSON.parse(jsonStr);
    return normalizePlanSteps(plan, params.city, candidates);
  } catch (error) {
    console.error("DeepSeek API 调用失败:", error);
    throw new Error("AI 行程生成失败，请稍后重试或使用离线模式");
  }
}

/**
 * 调用 DeepSeek API 重新生成单个地点
 */
export async function regenerateStepWithAI(params, existingSteps, stepIndex, reason) {
  const locationStr = `${params.province}${params.city}${params.district}${params.street || ""}`;
  const targetStep = existingSteps[stepIndex];
  const prevStep = existingSteps[stepIndex - 1];
  const nextStep = existingSteps[stepIndex + 1];
  const otherSteps = existingSteps.filter((_, i) => i !== stepIndex);
  const agentConstraintBlock = formatAgentConstraintBlock(params);
  
  const reasonText = reason === "visited" ? "用户已经去过这个地方" : "用户对这个地方不感兴趣";
  const otherPlaces = otherSteps.map(s => s.title).join("、");
  const targetArea = inferStepArea(targetStep);
  
  const systemPrompt = `你是一个专业的本地生活规划师。用户想要更换行程中的一个地点，${reasonText}。

你需要：
1. 只替换当前这张地点卡片，不能重排、增删或影响前后行程。
2. 推荐原地点邻近的替代场所，优先同商圈/同景区/同街区；不要跨区绕路。
3. 保持时间段（${targetStep.time}-${targetStep.endTime}）、活动类型（${targetStep.category}）和预算（${targetStep.price}）相近。
4. 对新地点的介绍、地址、标签、图片关键词都要同步调整，不能保留旧地点描述。
5. 确保新推荐与前后地点地理位置连续，尤其不能导致相邻交通卡片需要改变交通方式。
6. 继续满足用户自然语言解析出的出发点、交通、预算、距离和中间点策略。

输出格式必须是严格的 JSON：
{
  "id": "新唯一标识",
  "time": "${targetStep.time}",
  "endTime": "${targetStep.endTime}",
  "category": "活动类型",
  "title": "新场所名称",
  "desc": "简短描述（20-30字）",
  "location": "具体地址",
  "price": "价格信息",
  "tags": ["标签1", "标签2"],
  "status": "ready",
  "action": "建议提前预约",
  "image": "图片URL（使用 https://nocode.meituan.com/photo/search?keyword=关键词&width=400&height=300 格式）"
}`;

  const candidates = getCityPOICandidates(params.city, params.scene, params.budgetMax);
  const candidateBlock = formatCandidatesForPrompt(candidates, params.city);

  const userPrompt = `请为我推荐一个新的地点替换原来的"${targetStep.title}"：
- 地点：${locationStr}
- 场景：${getSceneName(params.scene)}
- 时间：${targetStep.time}-${targetStep.endTime}
- 类别：${targetStep.category}
- 预算参考：${targetStep.price}
- 原地点：${targetStep.title}（${targetStep.location || "地址未明"}）
- 原地点附近区域：${targetArea || "未识别，请从原地点和前后行程推断"}
- ${formatNeighborStep(prevStep, "上一站")}
- ${formatNeighborStep(nextStep, "下一站")}
- 现有其他地点：${otherPlaces}
- 目标城市：${params.city}（严禁推荐其他城市场所）
${agentConstraintBlock}

${params.city}候选 POI（优先参考）：
${candidateBlock}

请确保新推荐与原地点邻近，最好仍在"${targetArea || targetStep.location || params.city}"附近；不要重复推荐已有地点，且必须在${params.city}市内。只返回替换后的单个地点 JSON。`;

  try {
    const response = await requestDeepSeekChat(
      {
        model: "deepseek-chat",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.4,
        max_tokens: 800
      },
      { timeout: 18000 }
    );

    const content = response.data.choices[0].message.content;
    const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/({[\s\S]*})/);
    const jsonStr = jsonMatch ? jsonMatch[1] : content;
    const newStep = JSON.parse(jsonStr);
    const normalized = normalizePlanSteps({ steps: [newStep] }, params.city, candidates);

    return {
      ...normalized.steps[0],
      id: normalized.steps[0].id || `step-${Date.now()}`,
      time: targetStep.time,
      endTime: targetStep.endTime,};
  } catch (error) {
    console.error("DeepSeek API 重新生成失败:", error);
    throw new Error("地点更换失败，请稍后重试");
  }
}

function getSceneName(scene) {
  const names = {
    family: "亲子时光",
    friends: "朋友聚会",
    couple: "情侣约会",
    solo: "独处充电"
  };
  return names[scene] || "休闲出行";
}
