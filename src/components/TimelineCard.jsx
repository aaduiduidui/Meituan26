import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MapPin, Clock, ChevronDown, CheckCircle, AlertCircle, RefreshCw, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const statusConfig = {
  ready: { color: "bg-neon-cyan text-cosmic", icon: <CheckCircle size={14} />, text: "已就绪" },
  book: { color: "bg-neon-yellow text-cosmic", icon: <AlertCircle size={14} />, text: "需预约" },
  booked: { color: "bg-magenta text-white", icon: <CheckCircle size={14} />, text: "已预订" },
  queued: { color: "bg-neon-purple text-white", icon: <CheckCircle size={14} />, text: "已排队" },
};

const accentStyles = [
  {
    dot: "bg-magenta text-white ring-magenta/20",
    line: "from-magenta via-neon-cyan to-neon-yellow",
    border: "border-magenta/30 hover:border-magenta/60",
    time: "border-magenta/25 bg-magenta/[0.12] text-magenta",
    icon: "text-magenta",
  },
  {
    dot: "bg-neon-cyan text-cosmic ring-neon-cyan/20",
    line: "from-neon-cyan via-neon-yellow to-neon-orange",
    border: "border-neon-cyan/30 hover:border-neon-cyan/60",
    time: "border-neon-cyan/25 bg-neon-cyan/[0.12] text-neon-cyan",
    icon: "text-neon-cyan",
  },
  {
    dot: "bg-neon-yellow text-cosmic ring-neon-yellow/20",
    line: "from-neon-yellow via-magenta to-neon-purple",
    border: "border-neon-yellow/35 hover:border-neon-yellow/60",
    time: "border-neon-yellow/25 bg-neon-yellow/[0.12] text-neon-yellow",
    icon: "text-neon-yellow",
  },
  {
    dot: "bg-neon-orange text-white ring-neon-orange/20",
    line: "from-neon-orange via-magenta to-neon-purple",
    border: "border-neon-orange/30 hover:border-neon-orange/60",
    time: "border-neon-orange/25 bg-neon-orange/[0.12] text-neon-orange",
    icon: "text-neon-orange",
  },
  {
    dot: "bg-neon-purple text-white ring-neon-purple/20",
    line: "from-neon-purple via-neon-cyan to-magenta",
    border: "border-neon-purple/30 hover:border-neon-purple/60",
    time: "border-neon-purple/25 bg-neon-purple/[0.12] text-white",
    icon: "text-neon-purple",
  },
];

const isPureTransportStep = (step = {}) => {
  const title = step.title || "";
  const desc = step.desc || "";
  const text = `${title} ${desc}`;
  return step.category === "交通"
    || /^(从|前往|返回|返程|到达)|返回地铁站|前往地铁站|交通路线|返程路线/.test(title)
    || /(乘坐|换乘|搭乘).*(地铁|公交)|从.+(?:前往|到达|返回)|返回.+(?:校区|酒店|住处|地铁站)/.test(text);
};

const TimelineCard = ({ step, index, isLast, onReplace, isReplacing }) => {
  const [open, setOpen] = useState(false);
  const s = statusConfig[step.status] || statusConfig.ready;
  const accent = accentStyles[index % accentStyles.length];
  const travel = step.toolMeta?.travel;
  const weatherFit = step.toolMeta?.weatherFit;
  const pureTransport = isPureTransportStep(step);
  const categoryLabel = pureTransport ? "交通" : step.category;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.1 }}
                className="relative pb-4 pl-9 last:pb-0 sm:pb-5 sm:pl-11">
      <div className={`absolute left-0 top-1 z-10 flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-black ring-4 sm:h-8 sm:w-8 sm:text-xs sm:ring-8 ${accent.dot}`}>
        {index + 1}
      </div>
      {!isLast && <div className={`absolute bottom-0 left-[13px] top-8 w-px bg-gradient-to-b sm:left-[15px] sm:top-9 ${accent.line}`} />}

      <Card className={`group cursor-pointer overflow-hidden rounded-2xl border sm:rounded-3xl ${accent.border} bg-white/[0.06] shadow-[0_14px_34px_rgba(0,0,0,0.22)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/[0.08] hover:shadow-[0_22px_58px_rgba(0,0,0,0.34)]`}
            onClick={() => setOpen(!open)}>
        <CardContent className="p-3 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-black ${accent.time}`}>{step.time}-{step.endTime}</span>
                <span className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-white/45">{categoryLabel}</span>
              </div>
              <h3 className="break-words font-outfit text-lg font-black leading-tight text-white sm:text-xl">{step.title}</h3>
              <p className="mt-1 line-clamp-2 text-sm font-bold leading-relaxed text-white/58">{step.desc}</p>
            </div>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-cosmic/45 text-neon-cyan transition-colors group-hover:bg-neon-cyan/[0.12] sm:h-9 sm:w-9">
              <ChevronDown size={18} className={`transition-transform ${open ? "rotate-180" : ""}`} />
            </span>
          </div>

          <AnimatePresence>
            {open && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <img src={step.image} alt={step.title} className="my-3 h-36 w-full rounded-2xl border border-white/10 object-cover sm:my-4 sm:h-44" />
                <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-bold text-white/60">
                  <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-1"><MapPin size={14} className={`shrink-0 ${accent.icon}`} /><span className="truncate">{step.location}</span></span>
                  <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-1"><Clock size={14} className="shrink-0 text-neon-cyan" /><span className="truncate">{step.price}</span></span>
                </div>
                {travel && (
                  <div className="mb-3 rounded-2xl border border-neon-yellow/25 bg-neon-yellow/10 p-3">
                    <p className="text-xs text-neon-yellow font-black mb-2">双方地铁通勤</p>
                    <div className="space-y-1">
                      {travel.times.map((entry) => (
                        <p key={entry.origin} className="text-xs text-white/70 font-bold">
                          {entry.origin}：约 {entry.minutes} 分钟
                        </p>
                      ))}
                    </div>
                    <p className="text-[11px] text-white/45 font-bold mt-2">
                      平均 {travel.avgMinutes} 分钟，双方差值 {travel.balanceGap} 分钟
                    </p>
                  </div>
                )}
                {weatherFit?.tag && (
                  <div className="mb-3 rounded-2xl border border-neon-cyan/20 bg-neon-cyan/10 p-3">
                    <p className="text-xs text-neon-cyan font-black mb-1">天气适配</p>
                    <p className="text-xs text-white/65 font-bold leading-relaxed">
                      {weatherFit.tag}，已在排序时结合天气舒适度调整。
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 mb-3">
                  {step.tags.map(t => <span key={t} className="rounded-full border border-neon-cyan/25 bg-neon-cyan/10 px-2.5 py-1 text-xs font-bold text-neon-cyan">{t}</span>)}
                </div>
                <div className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-black ${s.color}`}>
                  {s.icon} {step.action}
                </div>

                {pureTransport ? (
                  <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-3 text-xs font-bold leading-relaxed text-white/50">
                    交通卡片会随前后地点自动同步，不支持单独替换。
                  </div>
                ) : null}

                {/* 更换地点按钮 */}
                {onReplace && !pureTransport && (
                  <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
                    <p className="text-xs text-white/50 font-bold mb-2">对这个地点不满意？</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onReplace(index, "visited");
                        }}
                        disabled={isReplacing}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-neon-purple/30 bg-neon-purple/10 px-3 py-2.5 text-xs font-black text-white transition-all hover:border-neon-purple/70 hover:bg-neon-purple/20 disabled:cursor-not-allowed disabled:opacity-50 sm:py-2"
                      >
                        <RefreshCw size={12} className={isReplacing ? "animate-spin" : ""} />
                        已去过，换一个
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onReplace(index, "dislike");
                        }}
                        disabled={isReplacing}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-neon-orange/30 bg-neon-orange/10 px-3 py-2.5 text-xs font-black text-white transition-all hover:border-neon-orange/70 hover:bg-neon-orange/20 disabled:cursor-not-allowed disabled:opacity-50 sm:py-2"
                      >
                        <X size={12} />
                        没兴趣，换一个
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default TimelineCard;
