import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Wallet, Clock, Users, Sparkles, Search, CheckCircle, AlertCircle, Loader2, Heart, User, Check, Mic, X, ChevronDown, MapPin } from "lucide-react";
import LocationPicker from "./LocationPicker";
import SelectField from "./SelectField";
import { parseGoal, SCENE_LABEL } from "@/lib/goalParser";
import { Slider } from "@/components/ui/slider";

const BUDGET_MIN = 50;
const BUDGET_MAX = 2000;
const BUDGET_STEP = 50;
const BUDGET_MIN_GAP = 100;
const BUDGET_MARKS = [50, 500, 1000, 2000];
const SCENES = [
  { key: "family", label: "亲子时光", hint: "轻松可停留", icon: Users },
  { key: "friends", label: "朋友聚会", hint: "热闹有分享", icon: Sparkles },
  { key: "couple", label: "情侣约会", hint: "氛围感优先", icon: Heart, lockPeople: "2人" },
  { key: "solo", label: "独处充电", hint: "安静放松", icon: User, lockPeople: "1人" },
];

const TIME_OPTIONS = Array.from({ length: 14 }, (_, i) => {
  const hour = i + 8;
  return { value: String(hour), label: `${hour}:00` };
});
const END_TIME_OPTIONS = Array.from({ length: 14 }, (_, i) => {
  const hour = i + 9;
  return { value: String(hour), label: `${hour}:00` };
});
const PEOPLE_OPTIONS = ["1人", "2人", "3-4人", "5人以上"];

const DEMO_PROMPT = "今天下午 4 点到 8 点，我想带老婆和 5 岁孩子在北京朝阳区附近玩，别离家太远，预算 500 以内，顺便安排晚饭，最后把计划发给小张确认。";

const PARSER_SOURCE_LABEL = {
  DeepSeek: "美小团AI",
  规则兜底: "本地识别",
  输入检查: "输入检查",
};

const PRIORITY_LABEL = {
  high: "重要",
  medium: "偏好",
  low: "可选",
};
const REQUIRED_MISSING_LABELS = new Set(["城市"]);
const DISPLAY_TEXT_REPLACEMENTS = [
  [/originLocations(?:\[\d+\])?(?:\.\w+)?/g, "出发点"],
  [/hardConstraints(?:\.\w+)?/g, "硬性条件"],
  [/softConstraints(?:\[\d+\])?(?:\.\w+)?/g, "偏好"],
  [/executionIntents(?:\.\w+)?/g, "执行偏好"],
  [/missingFields/g, "缺失信息"],
];

const toDisplayText = (value = "") => {
  let text = String(value || "").trim();
  for (const [pattern, label] of DISPLAY_TEXT_REPLACEMENTS) {
    text = text.replace(pattern, label);
  }
  return text;
};

const hasMeaningfulSubmitText = (value = "") => {
  const text = value.trim();
  if (!text) return false;
  if (/^\d+$/.test(text)) return false;

  const chineseChars = text.match(/[\u4e00-\u9fa5]/g)?.length || 0;
  const alphaChars = text.match(/[a-zA-Z]/g)?.length || 0;
  return chineseChars >= 2 || alphaChars >= 4;
};

function CustomizeSection({ id, title, summary, icon: Icon, activePanel, onToggle, children }) {
  const isOpen = activePanel === id;

  return (
    <div className={`overflow-hidden rounded-2xl border transition-colors ${
      isOpen ? "border-neon-cyan/55 bg-neon-cyan/[0.07]" : "border-white/10 bg-cosmic/35"
    }`}>
      <button
        type="button"
        onClick={() => onToggle(id)}
        className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-white/[0.04]"
        aria-expanded={isOpen}
      >
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-2xl ${
          isOpen ? "bg-neon-cyan text-cosmic" : "bg-white/10 text-white/55"
        }`}>
          <Icon size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-black text-white">{title}</span>
          <span className="mt-0.5 block truncate text-xs font-bold text-white/45">{summary}</span>
        </span>
        <ChevronDown
          size={18}
          className={`shrink-0 text-white/45 transition-transform ${isOpen ? "rotate-180 text-neon-cyan" : ""}`}
        />
      </button>
      {isOpen && (
        <div className="border-t border-white/10 px-3 pb-3 pt-3">
          {children}
        </div>
      )}
    </div>
  );
}

const toBudgetKey = (value) => {
  if (value <= 200) return "low";
  if (value <= 500) return "medium";
  if (value <= 1000) return "high";
  return "luxury";
};

const normalizeBudget = (value) => {
  const clamped = Math.min(BUDGET_MAX, Math.max(BUDGET_MIN, Number(value) || 500));
  return Math.round(clamped / BUDGET_STEP) * BUDGET_STEP;
};

const inferBudgetMin = (maxValue) => {
  const max = normalizeBudget(maxValue);
  const lower = normalizeBudget(Math.max(BUDGET_MIN, Math.round(max * 0.3)));
  return Math.min(lower, Math.max(BUDGET_MIN, max - BUDGET_MIN_GAP));
};

const normalizeBudgetRange = (range) => {
  const values = Array.isArray(range) ? range : [inferBudgetMin(range), range];
  let min = normalizeBudget(values[0]);
  let max = normalizeBudget(values[1]);

  if (min > max) [min, max] = [max, min];
  if (max - min < BUDGET_MIN_GAP) {
    if (max >= BUDGET_MAX) {
      min = Math.max(BUDGET_MIN, max - BUDGET_MIN_GAP);
    } else {
      max = Math.min(BUDGET_MAX, min + BUDGET_MIN_GAP);
    }
  }

  return [min, max];
};

const budgetLabel = (min, max) => {
  if (max >= BUDGET_MAX) return "上限灵活";
  if (max <= 200) return "轻量省心";
  if (max <= 500) return min <= 100 ? "舒适控制" : "精打细选";
  if (max <= 1000) return min >= 400 ? "品质优先" : "松弛安排";
  return "尽兴安排";
};

const budgetHint = (min, max) => {
  if (max >= BUDGET_MAX) return "保留价格弹性，优先安排体验更完整的选项";
  if (max <= 200) return "偏向免费、低价和轻量停留";
  if (max <= 500) return `把主要消费控制在 ¥${min}-¥${max} 内`;
  if (max <= 1000) return "可兼顾正餐、活动和适当休息";
  return "可优先选择口碑更高的场所";
};

// 从 localStorage 读取保存的地址
const getSavedLocation = () => {
  try {
    const saved = localStorage.getItem("weekend_plan_location");
    return saved ? JSON.parse(saved) : { province: "", city: "", district: "", street: "" };
  } catch {
    return { province: "", city: "", district: "", street: "" };
  };
};

export default function UserInputForm({ onSubmit, isLoading, initialDraft, onDraftChange }) {
  const [location, setLocation] = useState(() => initialDraft?.location || getSavedLocation());
  const [budgetRange, setBudgetRange] = useState(() => (
    normalizeBudgetRange(initialDraft?.budgetRange || [initialDraft?.budgetMin || 150, initialDraft?.budgetMax || 500])
  ));
  const [start, setStart] = useState(() => String(initialDraft?.start || initialDraft?.startHour || "14"));
  const [end, setEnd] = useState(() => String(initialDraft?.end || initialDraft?.endHour || "20"));
  const [people, setPeople] = useState(() => initialDraft?.people || "3人");
  const [scene, setScene] = useState(() => initialDraft?.scene || initialDraft?.scenes?.[0] || "friends");
  const [naturalGoal, setNaturalGoal] = useState(() => initialDraft?.naturalGoal || initialDraft?.agentGoal?.rawText || "");
  const [parsedGoal, setParsedGoal] = useState(() => initialDraft?.parsedGoal || null);
  const [parseError, setParseError] = useState("");
  const [isParsingGoal, setIsParsingGoal] = useState(false);
  const [showVoiceTeaser, setShowVoiceTeaser] = useState(false);
  const [activeCustomizePanel, setActiveCustomizePanel] = useState("");
  const [hasManualLocationInput, setHasManualLocationInput] = useState(false);
  const naturalGoalTextareaRef = useRef(null);
  const [budgetMin, budgetMax] = budgetRange;

  // 当地址变化时保存到 localStorage
  useEffect(() => {
    if (location.province || location.city) {
      localStorage.setItem("weekend_plan_location", JSON.stringify(location));
    }
  }, [location]);

  useEffect(() => {
    onDraftChange?.({
      location,
      budgetRange,
      budgetMin,
      budgetMax,
      start,
      end,
      startHour: Number(start),
      endHour: Number(end),
      people,
      scene,
      scenes: [scene],
      naturalGoal,
      parsedGoal,
      agentGoal: parsedGoal?.fields ? {
        rawText: parsedGoal.rawText,
        parsed: parsedGoal.fields,
      } : null,
    });
  }, [location, budgetRange, budgetMin, budgetMax, start, end, people, scene, naturalGoal, parsedGoal, onDraftChange]);

  // 场景变化时自动锁定人数
  useEffect(() => {
    const selectedScene = SCENES.find(s => s.key === scene);
    if (selectedScene?.lockPeople) {
      setPeople(selectedScene.lockPeople);
    }
  }, [scene]);

  useEffect(() => {
    const textarea = naturalGoalTextareaRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    textarea.style.height = `${Math.max(textarea.scrollHeight, 112)}px`;
  }, [naturalGoal]);

  const applyParsedGoal = (result) => {
    const fields = result?.fields;
    if (!fields) return;

    if (fields.location?.province || fields.location?.city) {
      const hasCity = !!fields.location.city;
      setLocation({
        province: fields.location.province || "",
        city: fields.location.city || "",
        district: hasCity ? fields.location.district || "" : "",
        street: hasCity ? fields.location.street || "" : "",
      });
    }
    if (fields.dayCount >= 2) {
      setStart("9");
      setEnd("21");
    } else if (fields.time) {
      setStart(String(fields.time.startHour));
      setEnd(String(fields.time.endHour));
    }
    if (fields.budgetMax) {
      const nextMax = normalizeBudget(fields.budgetMax);
      setBudgetRange(normalizeBudgetRange([fields.budgetMin || inferBudgetMin(nextMax), nextMax]));
    }
    if (fields.scene) setScene(fields.scene);
    if (fields.people) setPeople(fields.people);
  };

  const handleParseGoal = async (text = naturalGoal) => {
    setIsParsingGoal(true);
    try {
      const result = await parseGoal(text);
      setParsedGoal(result.fields ? result : null);
      setParseError(result.fields ? "" : result.invalidReason || "我还没看懂这句话想安排什么，可以补充地点、时间、人数或想做的事。");
      applyParsedGoal(result);
    } finally {
      setIsParsingGoal(false);
    }
  };

  const handleUseDemo = () => {
    setNaturalGoal(DEMO_PROMPT);
    handleParseGoal(DEMO_PROMPT);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const goalText = naturalGoal.trim();
    const hasGoalText = hasMeaningfulSubmitText(goalText);
    const hasManualRequiredInfo = hasManualLocationInput && !!location.city;
    let effectiveParsedGoal = parsedGoal;
    let parsedDuringSubmit = false;

    if (!goalText && !hasManualRequiredInfo) {
      setParseError("未选择必选信息：请输入一句话目标，或在个性化修改里至少选择城市信息。");
      return;
    }

    if (goalText && !hasGoalText) {
      setParseError("这句话暂时不像有效出行需求，请补充地点、时间、人数或想做的事。");
      return;
    }

    if (hasGoalText && (!effectiveParsedGoal?.fields || effectiveParsedGoal.rawText !== goalText)) {
      setIsParsingGoal(true);
      try {
        const result = await parseGoal(goalText);
        effectiveParsedGoal = result.fields ? result : null;
        parsedDuringSubmit = !!effectiveParsedGoal;
        setParsedGoal(effectiveParsedGoal);
        if (!result.fields) {
          setParseError(result.invalidReason || "我还没看懂这句话想安排什么，可以补充地点、时间、人数或想做的事。");
          return;
        }
        applyParsedGoal(result);
      } finally {
        setIsParsingGoal(false);
      }
    }

    const parsedFields = effectiveParsedGoal?.fields;
    const shouldUseFreshParse = parsedDuringSubmit && !!parsedFields;
    const parsedLocation = parsedFields?.location || {};
    const resolvedLocation = {
      province: shouldUseFreshParse ? (parsedLocation.province || location.province || "") : (location.province || parsedLocation.province || ""),
      city: shouldUseFreshParse ? (parsedLocation.city || location.city || "") : (location.city || parsedLocation.city || ""),
      district: shouldUseFreshParse ? (parsedLocation.district || location.district || "") : (location.district || parsedLocation.district || ""),
      street: shouldUseFreshParse ? (parsedLocation.street || location.street || "") : (location.street || parsedLocation.street || ""),
    };
    const isMultiDay = (parsedFields?.dayCount || 1) >= 2;
    const resolvedStartHour = isMultiDay
      ? 9
      : shouldUseFreshParse && parsedFields.time?.startHour
        ? parsedFields.time.startHour
        : Number(start);
    const resolvedEndHour = isMultiDay
      ? 21
      : shouldUseFreshParse && parsedFields.time?.endHour
        ? parsedFields.time.endHour
        : Number(end);
    const parsedBudgetMax = shouldUseFreshParse && parsedFields.budgetMax ? normalizeBudget(parsedFields.budgetMax) : null;
    const parsedBudgetRange = parsedBudgetMax
      ? normalizeBudgetRange([parsedFields.budgetMin || inferBudgetMin(parsedBudgetMax), parsedBudgetMax])
      : null;
    const resolvedBudgetMin = parsedBudgetRange?.[0] ?? budgetMin;
    const resolvedBudgetMax = parsedBudgetRange?.[1] ?? budgetMax;
    const resolvedPeople = shouldUseFreshParse && parsedFields.people ? parsedFields.people : people;
    const resolvedScene = shouldUseFreshParse && parsedFields.scene ? parsedFields.scene : scene;

    if (!resolvedLocation.city) {
      setParseError("未选择必选信息：请输入一句话目标，或在个性化修改里至少选择城市信息。");
      return;
    }
    setParseError("");
    onDraftChange?.({
      location: resolvedLocation,
      budgetRange: [resolvedBudgetMin, resolvedBudgetMax],
      budgetMin: resolvedBudgetMin,
      budgetMax: resolvedBudgetMax,
      start: String(resolvedStartHour),
      end: String(resolvedEndHour),
      startHour: resolvedStartHour,
      endHour: resolvedEndHour,
      people: resolvedPeople,
      scene: resolvedScene,
      scenes: [resolvedScene],
      naturalGoal,
      parsedGoal: effectiveParsedGoal,
      agentGoal: parsedFields ? {
        rawText: effectiveParsedGoal.rawText,
        parsed: parsedFields,
      } : null,
    });
    onSubmit({
      ...resolvedLocation,
      budgetKey: toBudgetKey(resolvedBudgetMax),
      budgetMin: resolvedBudgetMin,
      budgetMax: resolvedBudgetMax,
      startHour: resolvedStartHour,
      endHour: resolvedEndHour,
      people: resolvedPeople,
      scenes: [resolvedScene],
      useAI: true,
      naturalGoal,
      agentGoal: parsedFields ? {
        rawText: effectiveParsedGoal.rawText,
        parsed: parsedFields,
      } : null,
    });
  };

  // 判断是否人数被锁定
  const selectedScene = SCENES.find(s => s.key === scene);
  const isPeopleLocked = !!selectedScene?.lockPeople;
  const durationHours = Math.max(Number(end) - Number(start), 0);
  const selectedLocationSummary = [location.province, location.city, location.district].filter(Boolean).join(" ") || "还未选择城市";
  const requiredMissingItems = (parsedGoal?.missing || [])
    .map(toDisplayText)
    .filter((item) => REQUIRED_MISSING_LABELS.has(item));
  const ambiguityItems = (parsedGoal?.ambiguities || [])
    .map(toDisplayText)
    .filter(Boolean);
  const toggleCustomizePanel = (panelId) => {
    setActiveCustomizePanel((current) => current === panelId ? "" : panelId);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
      {/* 一句话任务入口 */}
      <div className="space-y-3 rounded-2xl border-2 border-neon-cyan bg-cosmic-muted/70 p-3 sm:border-4 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-neon-cyan font-black uppercase text-sm">
            <Search size={16} /> 一句话任务
          </label>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <button
              type="button"
              onClick={handleUseDemo}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-neon-cyan/35 bg-neon-cyan/10 px-3 text-xs font-black text-white/80 transition-all hover:border-neon-cyan/75 hover:bg-neon-cyan/18 hover:text-white active:scale-95"
            >
              <Sparkles size={14} className="text-neon-cyan" />
              填入演示
            </button>
            <button
              type="button"
              onClick={() => setShowVoiceTeaser(true)}
              className="group inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-neon-cyan/35 bg-neon-cyan/10 px-3 text-xs font-black text-white/80 transition-all hover:border-neon-cyan/75 hover:bg-neon-cyan/18 hover:text-white active:scale-95"
            >
              <Mic size={14} className="text-neon-cyan transition-transform group-hover:scale-110" />
              语音输入
            </button>
          </div>
        </div>
        <textarea
          ref={naturalGoalTextareaRef}
          value={naturalGoal}
          onChange={(e) => {
            setNaturalGoal(e.target.value);
            setParseError("");
          }}
          rows={4}
          placeholder="例如：今天下午 4 点到 8 点，带老婆和 5 岁孩子在北京朝阳区附近玩，预算 500 以内，顺便安排晚饭。"
          className="min-h-28 w-full resize-none overflow-hidden rounded-2xl border-2 border-white/20 bg-cosmic/80 px-3 py-3 text-sm font-bold leading-relaxed text-white placeholder:text-white/35 transition-colors focus:border-neon-cyan focus:outline-none sm:border-4 sm:px-4"
        />
        <p className="-mt-1 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-bold leading-relaxed text-white/55 sm:text-xs">
          Tips：如果有偏好，都可以告诉美小团哦，比如想出片、想做特种兵、想安静一点。
        </p>
        <button
          type="button"
          onClick={() => handleParseGoal()}
          disabled={isParsingGoal}
          className="h-11 w-full rounded-full border-2 border-white bg-neon-cyan text-sm font-black uppercase tracking-wide text-cosmic transition-colors hover:bg-neon-yellow sm:border-4 sm:tracking-wider"
        >
          {isParsingGoal ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 size={16} className="animate-spin" /> 大模型解析中
            </span>
          ) : "智能识别"}
        </button>

        {parseError && (
          <div className="flex items-center gap-2 text-neon-orange text-xs font-bold">
            <AlertCircle size={14} /> {parseError}
          </div>
        )}
        {parsedGoal?.fields && (
          <div className="rounded-2xl border-2 border-dashed border-white/20 bg-cosmic/70 p-3">
            <div className="flex items-center justify-between gap-3 mb-3">
              <p className="flex items-center gap-2 text-white font-black text-sm">
                <CheckCircle size={16} className="text-neon-cyan" /> 我理解的是
              </p>
              <span className="text-xs text-white/50 font-bold">
                {PARSER_SOURCE_LABEL[parsedGoal.source] || parsedGoal.source} · 置信度 {Math.round(parsedGoal.confidence * 100)}%
              </span>
            </div>
            {parsedGoal.intentSummary && (
              <p className="text-xs text-white/70 font-bold leading-relaxed mb-3">
                {parsedGoal.intentSummary}
              </p>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {parsedGoal.summaryItems.map((item) => (
                <div key={item.label} className="rounded-xl border-2 border-white/10 bg-white/5 px-3 py-2 min-w-0">
                  <p className="text-[11px] text-white/45 font-black mb-1">{item.label}</p>
                  <p className="text-xs text-white font-bold break-words">
                    {item.label === "场景" ? SCENE_LABEL[item.value] || item.value : item.value}
                  </p>
                </div>
              ))}
            </div>
            {parsedGoal.originItems?.length > 0 && (
              <div className="mt-3">
                <p className="text-[11px] text-neon-yellow font-black mb-2">出发点</p>
                <div className="space-y-2">
                  {parsedGoal.originItems.map((item, index) => (
                    <div key={`${item.name}-${index}`} className="rounded-xl bg-white/5 border-2 border-white/10 px-3 py-2">
                      <p className="text-xs text-white font-black">
                        {item.role ? `${item.role}：` : ""}{item.name}
                      </p>
                      <p className="text-[11px] text-white/55 font-bold mt-1">
                        {[item.province, item.city, item.district].filter(Boolean).join(" ")}
                        {item.transportHint ? ` · ${item.transportHint}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {parsedGoal.hardConstraintItems?.length > 0 && (
              <div className="mt-3">
                <p className="text-[11px] text-neon-cyan font-black mb-2">硬性约束</p>
                <div className="flex flex-wrap gap-2">
                  {parsedGoal.hardConstraintItems.map((item) => (
                    <span key={item} className="text-xs text-white font-bold border-2 border-neon-cyan/60 rounded-full px-2 py-1">
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {parsedGoal.softConstraintItems?.length > 0 && (
              <div className="mt-3">
                <p className="text-[11px] text-magenta font-black mb-2">软需求</p>
                <div className="space-y-2">
                  {parsedGoal.softConstraintItems.map((item, index) => (
                    <div key={`${item.type}-${index}`} className="flex items-start justify-between gap-2 rounded-xl bg-white/5 border-2 border-white/10 px-3 py-2">
                      <span className="text-xs text-white font-bold">{item.text}</span>
                      <span className="shrink-0 rounded-full border border-neon-yellow/30 bg-neon-yellow/10 px-2 py-0.5 text-[10px] font-black text-neon-yellow">
                        {PRIORITY_LABEL[item.priority] || "偏好"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {ambiguityItems.length > 0 && (
              <div className="mt-3">
                <p className="text-[11px] text-neon-orange font-black mb-2">需要确认</p>
                <div className="space-y-1">
                  {ambiguityItems.map((item) => (
                    <p key={item} className="text-xs text-neon-orange font-bold">· {item}</p>
                  ))}
                </div>
              </div>
            )}
            {requiredMissingItems.length > 0 && (
              <div className="mt-3 rounded-2xl border border-neon-yellow/25 bg-neon-yellow/10 p-3">
                <p className="mb-2 text-[11px] font-black text-neon-yellow">生成前必填</p>
                <div className="flex flex-wrap gap-2">
                  {requiredMissingItems.map((item) => (
                    <span key={item} className="rounded-full border border-neon-yellow/30 bg-cosmic/35 px-2 py-1 text-xs font-bold text-white/75">
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2 shadow-[0_18px_45px_rgba(0,0,0,0.16)] backdrop-blur sm:rounded-3xl sm:p-3">
          <div className="px-1 pb-1 pt-1">
            <p className="text-sm font-black text-white">个性化修改</p>
            <p className="mt-1 text-xs font-bold text-white/45">每次只展开一项，改完就可以直接生成。</p>
          </div>

          <CustomizeSection
            id="location"
            title="选择地点"
            summary={selectedLocationSummary}
            icon={MapPin}
            activePanel={activeCustomizePanel}
            onToggle={toggleCustomizePanel}
          >
            <LocationPicker
              value={location}
              onChange={setLocation}
              onInteract={() => setHasManualLocationInput(true)}
              embedded
            />
          </CustomizeSection>

          <CustomizeSection
            id="scene"
            title="出行场景"
            summary={SCENE_LABEL[scene] || scene}
            icon={Sparkles}
            activePanel={activeCustomizePanel}
            onToggle={toggleCustomizePanel}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SCENES.map((s) => {
                const Icon = s.icon;
                const isSelected = scene === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setScene(s.key)}
                    className={`relative min-h-[104px] overflow-hidden rounded-2xl border-2 p-3 text-left transition-all duration-200 active:scale-[0.98] ${
                      isSelected
                        ? "border-neon-cyan bg-neon-cyan/12 shadow-[0_0_0_1px_rgba(0,245,212,0.2),0_14px_32px_rgba(0,245,212,0.16)]"
                        : "border-white/10 bg-cosmic/35 hover:border-white/25 hover:bg-white/[0.07]"
                    }`}
                  >
                    <span className={`mb-3 grid h-9 w-9 place-items-center rounded-2xl ${
                      isSelected ? "bg-neon-cyan text-cosmic" : "bg-white/10 text-white/55"
                    }`}>
                      <Icon size={18} />
                    </span>
                    <span className="block text-sm font-black text-white">{s.label}</span>
                    <span className="mt-1 block text-xs font-bold text-white/45">{s.hint}</span>
                    {s.lockPeople && (
                      <span className="mt-2 inline-flex rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-black text-white/55">
                        {s.lockPeople}
                      </span>
                    )}
                    {isSelected && (
                      <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-neon-cyan text-cosmic">
                        <Check size={14} strokeWidth={4} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </CustomizeSection>

          <CustomizeSection
            id="budget"
            title="预算偏好"
            summary={`¥${budgetMin} - ¥${budgetMax} · ${budgetLabel(budgetMin, budgetMax)}`}
            icon={Wallet}
            activePanel={activeCustomizePanel}
            onToggle={toggleCustomizePanel}
          >
            <div className="flex flex-col gap-3 rounded-2xl border border-neon-cyan/15 bg-cosmic/35 p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="min-w-0 space-y-1">
                <p className="text-base font-black text-white sm:text-lg">本次预算区间</p>
                <p className="text-sm font-bold leading-relaxed text-white/55">{budgetHint(budgetMin, budgetMax)}</p>
              </div>
              <div className="relative w-full overflow-hidden rounded-2xl border border-neon-cyan/25 bg-neon-cyan/[0.08] px-3 py-2.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:w-auto sm:min-w-[132px] sm:shrink-0 sm:text-right">
                <div className="absolute -right-6 -top-6 h-16 w-16 rounded-full bg-neon-cyan/20 blur-2xl" />
                <p className="relative text-[10px] font-black uppercase tracking-[0.16em] text-white/45">区间</p>
                <p className="relative mt-1 bg-gradient-to-r from-neon-cyan to-neon-yellow bg-clip-text font-outfit text-xl font-black leading-none text-transparent">
                  ¥{budgetMin}-¥{budgetMax}
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-cosmic/40 px-3 py-2">
                <p className="text-[11px] font-black text-white/40">可接受消费</p>
                <p className="mt-1 text-sm font-black text-white">¥{budgetMin} - ¥{budgetMax}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-cosmic/40 px-3 py-2">
                <p className="text-[11px] font-black text-white/40">推荐偏好</p>
                <p className="mt-1 text-sm font-black text-neon-yellow">{budgetLabel(budgetMin, budgetMax)}</p>
              </div>
            </div>
            <Slider
              value={budgetRange}
              min={BUDGET_MIN}
              max={BUDGET_MAX}
              step={BUDGET_STEP}
              minStepsBetweenThumbs={BUDGET_MIN_GAP / BUDGET_STEP}
              onValueChange={(value) => setBudgetRange(normalizeBudgetRange(value))}
              className="mt-6 px-1 [&_[role=slider]]:h-8 [&_[role=slider]]:w-8 [&_[role=slider]]:border-4 [&_[role=slider]]:border-cosmic [&_[role=slider]]:bg-neon-cyan [&_[role=slider]]:shadow-[0_0_0_5px_rgba(0,245,212,0.16)] [&_[role=slider]:focus-visible]:ring-neon-yellow [&_[data-orientation=horizontal]]:h-3 [&_.bg-primary]:bg-gradient-to-r [&_.bg-primary]:from-neon-cyan [&_.bg-primary]:to-neon-yellow [&_.bg-secondary]:bg-white/10 sm:mt-5"
            />
            <div className="mt-3 flex items-center justify-between text-[11px] font-black text-white/45 sm:text-xs">
              {BUDGET_MARKS.map((mark) => (
                <span key={mark}>{mark === BUDGET_MAX ? `¥${mark}+` : `¥${mark}`}</span>
              ))}
            </div>
          </CustomizeSection>

          <CustomizeSection
            id="time"
            title="时间窗口"
            summary={`${start}:00 - ${end}:00`}
            icon={Clock}
            activePanel={activeCustomizePanel}
            onToggle={toggleCustomizePanel}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SelectField
                label="开始"
                value={start}
                placeholder="开始时间"
                options={TIME_OPTIONS}
                onChange={setStart}
                accent="purple"
                icon={Clock}
              />
              <SelectField
                label="结束"
                value={end}
                placeholder="结束时间"
                options={END_TIME_OPTIONS}
                onChange={setEnd}
                accent="purple"
                icon={Clock}
              />
            </div>
            <div className="mt-3 rounded-2xl border border-neon-purple/20 bg-neon-purple/10 px-3 py-2 text-xs font-black text-white/60">
              {start}:00 - {end}:00 · {durationHours > 0 ? `约 ${durationHours} 小时可安排` : "结束时间需要晚于开始时间"}
            </div>
          </CustomizeSection>

          <CustomizeSection
            id="people"
            title="出行人数"
            summary={isPeopleLocked ? `${people} · 已按场景锁定` : people}
            icon={Users}
            activePanel={activeCustomizePanel}
            onToggle={toggleCustomizePanel}
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PEOPLE_OPTIONS.map((item) => {
                const isSelected = people === item;
                const isDisabled = isPeopleLocked && !isSelected;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPeople(item)}
                    disabled={isDisabled}
                    className={`h-11 rounded-2xl border-2 text-sm font-black transition-all duration-200 active:scale-[0.98] sm:h-12 ${
                      isSelected
                        ? "border-neon-orange bg-neon-orange/20 text-white shadow-[0_12px_30px_rgba(255,107,53,0.18)]"
                        : "border-white/10 bg-cosmic/35 text-white/50 hover:border-white/25 hover:text-white"
                    } ${isDisabled ? "cursor-not-allowed opacity-30 hover:border-white/10 hover:text-white/50" : ""}`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
            {isPeopleLocked && (
              <p className="mt-3 rounded-2xl border border-neon-purple/20 bg-neon-purple/10 px-3 py-2 text-xs font-bold text-white/55">
                {scene === "solo" ? "独处充电" : "情侣约会"}已自动匹配为 {people}
              </p>
            )}
          </CustomizeSection>
          <button
            type="submit"
            disabled={isLoading}
            className="group relative mt-2 h-12 w-full overflow-hidden rounded-2xl border border-neon-cyan/45 bg-cosmic/80 text-white shadow-[0_18px_48px_rgba(0,245,212,0.18)] transition-all duration-300 hover:-translate-y-0.5 hover:border-neon-yellow/60 hover:shadow-[0_22px_58px_rgba(0,245,212,0.28)] active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:border-neon-cyan/45 disabled:hover:shadow-[0_18px_48px_rgba(0,245,212,0.18)] sm:h-14 sm:rounded-3xl"
          >
            <span className="absolute inset-0 bg-gradient-to-r from-magenta/80 via-neon-purple/75 to-neon-cyan/85 opacity-90 transition-opacity group-hover:opacity-100" />
            <span className="absolute inset-[2px] rounded-[calc(1.5rem-2px)] bg-cosmic/70 backdrop-blur-sm" />
            <span className="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent" />
            <span className="relative flex h-full items-center justify-center gap-2 px-4 text-sm font-black tracking-wide sm:text-base">
              {isLoading ? (
                <Loader2 size={18} className="animate-spin text-neon-cyan" />
              ) : (
                <Sparkles size={18} className="text-neon-yellow" />
              )}
              <span>{isLoading ? "美小团AI助手规划中" : "立即生成专属行程"}</span>
            </span>
          </button>
        </div>
      {showVoiceTeaser && typeof document !== "undefined" && createPortal((
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/70 px-4 pb-8 pt-6 backdrop-blur-sm sm:pt-10"
          role="dialog"
          aria-modal="true"
          aria-labelledby="voice-teaser-title"
          onClick={() => setShowVoiceTeaser(false)}
        >
          <div
            className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-neon-cyan/45 bg-cosmic-muted p-5 text-center shadow-[0_24px_80px_rgba(0,245,212,0.28)]"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              aria-label="关闭"
              onClick={() => setShowVoiceTeaser(false)}
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:border-neon-cyan/50 hover:text-white"
            >
              <X size={17} />
            </button>
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-neon-cyan/45 bg-neon-cyan/10 text-neon-cyan shadow-[0_0_32px_rgba(0,245,212,0.2)]">
              <Mic size={28} />
            </div>
            <p className="mb-2 text-xs font-black uppercase tracking-[0.22em] text-neon-cyan">
              Voice Lab
            </p>
            <h3 id="voice-teaser-title" className="text-2xl font-black text-white">
              语音小助手还在练耳朵
            </h3>
            <p className="mt-3 text-sm font-bold leading-relaxed text-white/70">
              这枚按钮已经就位，但小团还在认真打磨听写体验。先用文字告诉我你的计划，语音输入敬请期待哦~
            </p>
            <button
              type="button"
              onClick={() => setShowVoiceTeaser(false)}
              className="mt-5 h-11 w-full rounded-2xl border border-neon-cyan/50 bg-neon-cyan/15 text-sm font-black text-neon-cyan transition-colors hover:bg-neon-cyan hover:text-cosmic"
            >
              好的，先用文字安排
            </button>
          </div>
        </div>
      ), document.body)}
    </form>
  );
}
