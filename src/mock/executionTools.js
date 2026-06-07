import { ACTIVITIES } from "../data/activities.js";
import { citiesMatch, filterByCity, normalizeCityName } from "../lib/cityUtils.js";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const actionLabel = {
  reservation: "预约餐厅",
  queue: "加入排队",
  ticket: "锁定票务",
  route: "确认路线",
  visit: "确认前往",
  message: "发送计划",
  repair: "自动修复",
};

function isMealStep(step) {
  const text = `${step.category || ""} ${step.title || ""} ${step.desc || ""}`;
  return /(餐|饭|饮|午餐|晚餐|下午茶|咖啡|茶)/.test(text);
}

function isTransitStep(step) {
  const text = `${step.category || ""} ${step.title || ""} ${step.desc || ""} ${step.location || ""}`;
  return /(交通|返程|地铁|公交|打车|路线|出发|到达|换乘)/.test(text);
}

function needsTicket(step) {
  const text = `${step.category || ""} ${step.title || ""} ${step.desc || ""} ${step.action || ""} ${step.price || ""}`;
  return /(票|展|馆|剧|演出|预约|购票|门票|入场)/.test(text) || step.status === "book";
}

const GENERIC_COMPANION_WORDS = new Set([
  "朋友",
  "同学",
  "同事",
  "家人",
  "孩子",
  "小孩",
  "宝宝",
  "同行人",
  "同伴",
]);

const RELATION_WORDS = [
  "女朋友",
  "男朋友",
  "老婆",
  "老公",
  "姐姐",
  "哥哥",
  "妹妹",
  "弟弟",
  "闺蜜",
  "同学",
  "同事",
  "朋友",
  "妈妈",
  "爸爸",
  "父母",
  "家人",
  "孩子",
];

function cleanContactName(value = "") {
  return String(value)
    .replace(/[，。！？、；：,.!?;:\s]/g, "")
    .replace(/^(和|跟|与|同|一起|一块儿|一块|一起去|一起吃)/, "")
    .replace(/(一起|一块儿|一块|聚会|吃饭|晚餐|午餐|火锅|出行|游玩|见面).*$/, "")
    .trim();
}

function pickCompanionContact(values = []) {
  const normalized = values
    .flatMap((value) => String(value || "").split(/[\/、,，]/))
    .map(cleanContactName)
    .filter(Boolean);

  for (const value of normalized) {
    const relation = RELATION_WORDS.find((word) => value.includes(word));
    if (relation && !GENERIC_COMPANION_WORDS.has(relation)) return relation;
  }

  return normalized[0] || "";
}

function inferPeopleCount(value) {
  const text = String(value || "");
  if (/1/.test(text)) return 1;
  if (/2/.test(text)) return 2;
  if (/5|以上/.test(text)) return 5;
  return 3;
}

function inferPlanCity(plan) {
  return normalizeCityName(
    plan?._params?.city
    || plan?._params?.agentGoal?.parsed?.location?.city
    || plan?.weather?.city
    || plan?.city
    || ""
  );
}

function inferAreaFromText(value = "") {
  const text = String(value || "");
  const match = text.match(/([\u4e00-\u9fa5]{2,8})(?:区|县|街|路|商圈|公园|景区|太古里|三里屯|西湖|河坊街|珠江新城|南山|福田|武侯|青羊|成华)/);
  return match?.[0] || "";
}

function normalizeCandidate(item = {}) {
  return {
    city: normalizeCityName(item.city),
    title: item.title,
    area: item.area || inferAreaFromText(`${item.location || ""} ${item.title || ""}`),
    category: item.category,
    price: item.price || item.priceText || (item.priceValue === 0 ? "免费" : ""),
    priceValue: Number(item.priceValue) || 0,
    detail: item.desc || item.detail || "",
    seats: item.seats,
    ticketStock: item.ticketStock,
    timeSlot: item.timeSlot,
  };
}

function getCityReplacementCandidates(city, type) {
  const normalizedCity = normalizeCityName(city);
  if (!normalizedCity) return [];
  const cityItems = filterByCity(ACTIVITIES, normalizedCity).map(normalizeCandidate);
  const filtered = cityItems.filter((item) => (
    type === "restaurant"
      ? item.category === "餐饮"
      : item.category !== "餐饮"
  ));

  const seen = new Set();
  return filtered.filter((item) => {
    const key = `${item.city}-${item.title}`;
    if (!item.title || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function candidateScore(candidate, action, type) {
  let score = 0;
  if (action.city && citiesMatch(candidate.city, action.city)) score -= 100;
  if (action.area && candidate.area && (candidate.area.includes(action.area) || action.area.includes(candidate.area))) score -= 35;
  if (type === "activity" && candidate.priceValue === 0) score -= 8;
  if (type === "restaurant" && candidate.seats && candidate.seats >= (action.peopleCount || 2)) score -= 10;
  if (candidate.title === action.target) score += 1000;
  if (candidate.priceValue) score += Math.min(candidate.priceValue / 20, 20);
  return score;
}

function buildGenericReplacement(action, type) {
  const cityLabel = normalizeCityName(action.city || "") || "同城";
  if (type === "restaurant") {
    return {
      title: `${cityLabel}可预约替代餐厅`,
      area: action.area || cityLabel,
      price: action.price || "按原预算",
      detail: `${cityLabel}餐厅候选不足，已保留原用餐时间并切换到同城可预约餐厅。`,
    };
  }

  return {
    title: `${cityLabel}开放式替代活动`,
    area: action.area || cityLabel,
    category: "休闲",
    price: "按现场可预约状态",
    detail: `${cityLabel}活动候选不足，已切换为同城可预约或开放式活动，避免跨城换场。`,
  };
}

export function resolveShareContact(plan) {
  const parsed = plan?._params?.agentGoal?.parsed;
  const explicitContact = cleanContactName(parsed?.contactToShare || parsed?.executionIntents?.contactToShare);
  if (explicitContact) return explicitContact;

  const companionContact = pickCompanionContact([
    ...(parsed?.companions || []),
    ...(parsed?.originLocations || []).map((origin) => origin.role),
  ]);

  return companionContact || "同行人";
}

function buildStepAction(step, index, plan) {
  const city = inferPlanCity(plan);
  const baseAction = {
    sourceStepIndex: index,
    city,
    peopleCount: plan?._params?.agentGoal?.parsed?.peopleCount || inferPeopleCount(plan?._params?.people || plan?.people),
    area: step.toolMeta?.area || step.area || inferAreaFromText(`${step.location || ""} ${step.title || ""}`),
    time: step.time,
    endTime: step.endTime,
    price: step.price,
  };

  if (isTransitStep(step)) {
    return {
      ...baseAction,
      id: `route-${index}`,
      type: "route",
      title: actionLabel.route,
      target: step.title,
      detail: step.toolMeta?.travel
        ? `已按双方地铁平均 ${step.toolMeta.travel.avgMinutes} 分钟校验`
        : "已确认路线和时间窗口",
    };
  }

  if (isMealStep(step)) {
    const type = step.status === "queued" || /排队/.test(step.action || "") ? "queue" : "reservation";
    return {
      ...baseAction,
      id: `${type}-${index}`,
      type,
      title: actionLabel[type],
      target: step.title,
      detail: type === "queue" ? "已获取排队号并开启到号提醒" : "已提交用餐人数和到店时间",
    };
  }

  if (needsTicket(step)) {
    return {
      ...baseAction,
      id: `ticket-${index}`,
      type: "ticket",
      title: actionLabel.ticket,
      target: step.title,
      detail: "已锁定入场名额或预约凭证",
    };
  }

  return {
    ...baseAction,
    id: `visit-${index}`,
    type: "visit",
    title: actionLabel.visit,
    target: step.title,
    detail: "已加入最终行程清单",
  };
}

export function buildExecutionActions(plan) {
  const stepActions = (plan?.steps || []).map((step, index) => buildStepAction(step, index, plan));
  let ticketActions = stepActions.filter((action) => action.type === "ticket");
  if (!ticketActions.length) {
    const visitIndex = stepActions.findIndex((action) => action.type === "visit");
    if (visitIndex >= 0) {
      stepActions[visitIndex] = {
        ...stepActions[visitIndex],
        id: `ticket-${stepActions[visitIndex].sourceStepIndex}`,
        type: "ticket",
        title: "预约入场",
        detail: "已尝试预约入场名额或活动凭证",
      };
      ticketActions = [stepActions[visitIndex]];
    }
  }

  let noSeatDemoMarked = false;
  let noTicketDemoMarked = false;
  let timeConflictDemoMarked = false;
  const executableStepActions = stepActions.map((action) => {
    if (!timeConflictDemoMarked && action.type === "route") {
      timeConflictDemoMarked = true;
      return {
        ...action,
        shouldFailTimeConflict: true,
        detail: `${action.detail}；若通勤延误将自动调整后续节奏`,
      };
    }
    if (!noSeatDemoMarked && (action.type === "reservation" || action.type === "queue")) {
      noSeatDemoMarked = true;
      return {
        ...action,
        shouldFailNoSeats: true,
        detail: `${action.detail}；若无座将自动替换同城/附近餐厅`,
      };
    }
    if (!noTicketDemoMarked && action.type === "ticket") {
      noTicketDemoMarked = true;
      return {
        ...action,
        shouldFailNoTickets: true,
        detail: `${action.detail}；若无票将自动替换同城/附近活动`,
      };
    }
    return action;
  });
  const contact = resolveShareContact(plan);

  return [
    ...executableStepActions,
    {
      id: "message-final",
      type: "message",
      title: actionLabel.message,
      target: contact,
      detail: `已把最终行程发送给${contact}`,
    },
  ].map((action, index) => ({
    ...action,
    index,
    status: "pending",
    result: "",
  }));
}

function pickReplacementRestaurant(action) {
  const normalizedTarget = action.target || "";
  const candidates = getCityReplacementCandidates(action.city, "restaurant")
    .filter((restaurant) => restaurant.title !== normalizedTarget)
    .filter((restaurant) => !restaurant.seats || restaurant.seats >= (action.peopleCount || 2))
    .sort((a, b) => candidateScore(a, action, "restaurant") - candidateScore(b, action, "restaurant"));

  return candidates[0] || buildGenericReplacement(action, "restaurant");
}

function pickReplacementActivity(action) {
  const normalizedTarget = action.target || "";
  const candidates = getCityReplacementCandidates(action.city, "activity")
    .filter((activity) => activity.title !== normalizedTarget)
    .filter((activity) => activity.ticketStock === undefined || activity.ticketStock > 0)
    .sort((a, b) => candidateScore(a, action, "activity") - candidateScore(b, action, "activity"));

  return candidates[0] || buildGenericReplacement(action, "activity");
}

export function buildRestaurantRepairActions(failedAction) {
  const replacement = pickReplacementRestaurant(failedAction);
  const baseIndex = failedAction.index + 0.1;

  return [
    {
      id: `repair-${failedAction.id}`,
      type: "repair",
      title: "改约完成",
      target: replacement.title,
      detail: `${failedAction.target} 当前无座，已改约为 ${replacement.title}。${replacement.detail}`,
      replacesTarget: failedAction.target,
      area: replacement.area,
      price: replacement.price,
      time: failedAction.time,
      endTime: failedAction.endTime,
      sourceStepIndex: failedAction.sourceStepIndex,
      repairAttempt: true,
      repairKind: "restaurant",
      index: baseIndex,
      status: "pending",
      result: "",
    },
  ];
}

export function buildTicketRepairActions(failedAction) {
  const replacement = pickReplacementActivity(failedAction);
  const baseIndex = failedAction.index + 0.1;

  return [
    {
      id: `repair-${failedAction.id}`,
      type: "repair",
      repairKind: "activity",
      title: "换场完成",
      target: replacement.title,
      detail: `${failedAction.target} 当前无票/预约已满，已换为 ${replacement.title} 并重新锁定名额。${replacement.detail}`,
      replacesTarget: failedAction.target,
      area: replacement.area,
      price: replacement.price,
      time: failedAction.time,
      endTime: failedAction.endTime,
      sourceStepIndex: failedAction.sourceStepIndex,
      repairAttempt: true,
      index: baseIndex,
      status: "pending",
      result: "",
    },
  ];
}

export function buildTimeConflictRepairActions(failedAction) {
  const delayMinutes = failedAction.delayMinutes || 25;
  const baseIndex = failedAction.index + 0.1;

  return [
    {
      id: `repair-${failedAction.id}`,
      type: "repair",
      repairKind: "time",
      title: "调时完成",
      target: failedAction.target,
      detail: `检测到通勤延误约 ${delayMinutes} 分钟，已压缩低优先级停留时间并顺延后续预约。`,
      sourceStepIndex: failedAction.sourceStepIndex,
      time: failedAction.time,
      endTime: failedAction.endTime,
      delayMinutes,
      index: baseIndex,
      status: "pending",
      result: "",
    },
  ];
}

export async function executeMockAction(action) {
  const durationMs = 480 + action.index * 90;
  await delay(durationMs);

  if (action.shouldFailNoSeats && !action.repairAttempt) {
    return {
      ...action,
      status: "failed",
      failureType: "no_seats",
      durationMs,
      detail: `${action.target} 当前无座/排队已满，正在自动查找同城/附近替代餐厅`,
      result: "NO-SEAT",
    };
  }

  if (action.shouldFailNoTickets && !action.repairAttempt) {
    return {
      ...action,
      status: "failed",
      failureType: "no_tickets",
      durationMs,
      detail: `${action.target} 当前无票/预约已满，正在自动查找同城/附近替代活动`,
      result: "NO-TICKET",
    };
  }

  if (action.shouldFailTimeConflict && !action.repairAttempt) {
    return {
      ...action,
      status: "failed",
      failureType: "time_conflict",
      delayMinutes: 25,
      durationMs,
      detail: `${action.target} 路线出现拥堵/换乘延误，预计晚到 25 分钟，正在自动调整后续时间`,
      result: "TIME-CONFLICT",
    };
  }

  const confirmationPrefix = {
    reservation: "RSV",
    queue: "QUE",
    ticket: "TCK",
    route: "RTE",
    visit: "VIS",
    message: "MSG",
    repair: "FIX",
  }[action.type] || "ACT";
  const serial = Math.round((Number(action.index) || 0) * 10) + 1;

  return {
    ...action,
    status: "success",
    durationMs,
    result: `${confirmationPrefix}-${String(serial).padStart(3, "0")}`,
  };
}
