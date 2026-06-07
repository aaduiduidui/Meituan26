import { motion } from "framer-motion";
import { CalendarCheck, Cloud, CloudRain, Clock, Share2, Sun, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import TimelineCard from "./TimelineCard";
import FloatingShapes from "./FloatingShapes";

const cleanDisplayTitle = (value) => {
  const title = String(value || "")
    .replace(/[《》"'“”]/g, "")
    .replace(/[：:，,。.!！?？、]/g, "")
    .replace(/行程|方案|计划|半日|下午|晚上|上午|午后/g, "")
    .trim();

  if (!title || title.length > 10) return "";
  return title;
};

const simplifyPlanTitle = (plan) => {
  const aiTitle = cleanDisplayTitle(plan.displayTitle || plan.shortTitle || plan.poeticTitle);
  if (aiTitle) return aiTitle;

  const title = plan.title || "专属行程";
  const firstStepLocation = plan.steps?.[0]?.location || "";
  const titleLead = title.split(/[：:]/)[0] || title;
  const areaSource = `${firstStepLocation} ${titleLead}`;
  const areaMatch = areaSource.match(/([\u4e00-\u9fa5]{2,6})(?:区|县|市|镇|岛)/);
  const place = areaMatch?.[1]?.replace(/北京|上海|广州|深圳|乌海/g, "") || "";
  const text = `${title} ${plan.subtitle || ""} ${(plan.steps || []).map((step) => `${step.category || ""}${step.title || ""}${step.desc || ""}`).join(" ")}`;
  const mood = text.includes("亲子") || text.includes("孩子") || text.includes("家庭")
    ? "暖游"
    : text.includes("公园") || text.includes("户外") || text.includes("漫步")
      ? "漫步"
      : text.includes("晚") || text.includes("夜")
        ? "晚风"
        : text.includes("约会") || text.includes("浪漫")
          ? "微醺"
          : text.includes("独处") || text.includes("安静")
            ? "慢游"
            : "小聚";

  if (place) return `${place}${mood}`.slice(0, 8);
  return titleLead
    .replace(/^[\s，。:：-]+|[\s，。:：-]+$/g, "")
    .replace(/午后至傍晚|下午至傍晚|下午和晚上|半日|温馨时光|专属|行程|朋友|亲子|聚会|游/g, "")
    .slice(0, 8) || "今日小游";
};

const WEATHER_ICON = {
  sun: Sun,
  cloud: Cloud,
  rain: CloudRain,
};

const WeatherIcon = ({ icon, size = 22, className = "" }) => {
  const Icon = WEATHER_ICON[icon] || Cloud;
  return <Icon size={size} className={className} />;
};

const WeatherSummaryStrip = ({ weather }) => {
  if (!weather) return null;

  const current = weather.current || {};
  return (
    <div className="mt-4 rounded-2xl border border-neon-cyan/20 bg-neon-cyan/[0.07] px-3 py-3">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/[0.08] text-neon-cyan">
          <WeatherIcon icon={current.icon} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black text-neon-cyan">天气已纳入规划</p>
          <p className="mt-0.5 truncate text-sm font-black text-white">
            {weather.city} · {current.condition} {current.temperature}°C
          </p>
        </div>
        <span className="hidden rounded-full border border-white/10 bg-cosmic/45 px-2.5 py-1 text-[11px] font-black text-white/55 sm:inline-flex">
          户外比例已校准
        </span>
      </div>
      <p className="mt-2 line-clamp-2 text-xs font-bold leading-relaxed text-white/55">
        {weather.advice}
      </p>
    </div>
  );
};

const getDurationSummaryLabel = (plan) => {
  const dayCount = plan.dayCount || plan.days?.length || 0;
  if (dayCount >= 2) return `${dayCount}天行程摘要`;
  return "半日行程摘要";
};

const PlanView = ({ plan, onShare, onConfirm, onReplaceStep, replacingStepIndex }) => {
  const displayTitle = simplifyPlanTitle(plan);
  const durationSummaryLabel = getDurationSummaryLabel(plan);
  const scheduleGroups = plan.days?.length
    ? plan.days
    : [{ dayIndex: 1, label: "", steps: plan.steps || [] }];

  return (
    <div className="relative min-h-screen overflow-hidden bg-cosmic pb-28 sm:pb-32">
      <div className="absolute inset-0 opacity-10 pattern-dots" />
      <div className="absolute inset-0 opacity-5 pattern-mesh" />
      <FloatingShapes />

      <div className="relative z-10 px-3 pt-10 sm:px-6 sm:pt-12">
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto max-w-xl overflow-hidden rounded-3xl border border-white/10 bg-white/[0.06] shadow-[0_20px_70px_rgba(0,0,0,0.28)] backdrop-blur-xl"
        >
          <div className="h-1 bg-gradient-to-r from-neon-cyan via-magenta to-neon-yellow" />
          <div className="p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-full border border-neon-cyan/25 bg-neon-cyan/10 px-3 py-1 text-[11px] font-black text-neon-cyan">
                {plan.recommendationReasons?.length ? "美小团 AI 推荐" : "美小团 AI 规划"}
              </span>
              <span className="text-[11px] font-bold text-white/40">{durationSummaryLabel}</span>
            </div>

            <h1 className="mb-2 break-words font-outfit text-2xl font-black leading-tight text-white sm:text-3xl md:text-4xl">
              {displayTitle}
            </h1>
            <p className="text-sm font-bold leading-relaxed text-white/58 sm:text-base">{plan.subtitle}</p>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-2xl border border-neon-cyan/15 bg-cosmic/35 px-3 py-2.5">
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-black text-neon-cyan"><Clock size={13} />时长</p>
                <p className="text-sm font-black text-white">{plan.duration}</p>
              </div>
              <div className="rounded-2xl border border-magenta/15 bg-cosmic/35 px-3 py-2.5">
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-black text-magenta"><Users size={13} />人数</p>
                <p className="text-sm font-black text-white">{plan.people}</p>
              </div>
              <div className="rounded-2xl border border-neon-yellow/15 bg-cosmic/35 px-3 py-2.5">
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-black text-neon-yellow"><Wallet size={13} />预算</p>
                <p className="text-sm font-black text-white">{plan.budget}</p>
              </div>
            </div>

            <WeatherSummaryStrip weather={plan.weather} />
          </div>
        </motion.div>
      </div>

      <div className="relative z-10 mx-auto max-w-xl px-3 py-5 sm:p-4 sm:pt-5">
        <div className="mb-5 flex flex-col items-start gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
          <div>
            <p className="mb-1 text-xs font-black uppercase tracking-[0.18em] text-neon-cyan/70">Schedule</p>
            <h2 className="font-outfit text-2xl font-black text-white sm:text-3xl">行程安排</h2>
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-bold text-white/45">点击卡片可更换地点</span>
        </div>
        {scheduleGroups.map((group, groupIndex) => {
          const globalOffset = scheduleGroups
            .slice(0, groupIndex)
            .reduce((sum, item) => sum + (item.steps?.length || 0), 0);

          return (
            <div key={`day-${group.dayIndex || groupIndex}`} className="mb-6 last:mb-0">
              {group.label ? (
                <div className="mb-4 flex items-center gap-3">
                  <span className="rounded-full border border-neon-yellow/30 bg-neon-yellow/10 px-3 py-1 text-[11px] font-black uppercase tracking-[0.16em] text-neon-yellow">
                    Day {group.dayIndex}
                  </span>
                  <h3 className="font-outfit text-lg font-black text-white sm:text-xl">{group.label}</h3>
                </div>
              ) : null}
              {group.steps.map((step, i) => {
                const globalIndex = globalOffset + i;
                const isLastInPlan = groupIndex === scheduleGroups.length - 1 && i === group.steps.length - 1;
                return (
                  <TimelineCard
                    key={`${step.id}-${globalIndex}`}
                    step={step}
                    index={globalIndex}
                    isLast={isLastInPlan}
                    onReplace={onReplaceStep}
                    isReplacing={replacingStepIndex === globalIndex}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-40 mx-auto flex max-w-xl gap-2 border-t border-white/10 bg-cosmic/90 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-18px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:gap-3 sm:p-4">
        <Button variant="outline" className="h-11 flex-1 gap-1.5 rounded-2xl border border-neon-cyan/35 bg-neon-cyan/10 text-xs font-black text-white shadow-none transition-all hover:-translate-y-0.5 hover:border-neon-cyan/70 hover:bg-neon-cyan/20 hover:text-white active:translate-y-0 sm:h-12 sm:gap-2 sm:text-sm" onClick={onShare}>
          <Share2 size={18} /> 分享
        </Button>
        <Button className="group relative h-11 flex-[2] overflow-hidden rounded-2xl border border-neon-yellow/35 bg-cosmic text-xs font-black text-white shadow-[0_14px_36px_rgba(0,245,212,0.18)] transition-all duration-300 hover:-translate-y-0.5 hover:border-neon-yellow/70 hover:shadow-[0_18px_48px_rgba(0,245,212,0.28)] active:translate-y-0 active:scale-[0.98] sm:h-12 sm:text-sm" onClick={onConfirm}>
          <span className="absolute inset-0 bg-gradient-to-r from-magenta/85 via-neon-purple/80 to-neon-cyan/90 opacity-95 transition-opacity group-hover:opacity-100" />
          <span className="absolute inset-[2px] rounded-[14px] bg-cosmic/55" />
          <span className="relative inline-flex items-center gap-2">
            <CalendarCheck size={18} /> 一键安排行程
          </span>
        </Button>
      </div>
    </div>
  );
};

export default PlanView;
