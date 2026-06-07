import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Bot,
  Check,
  CloudSun,
  Compass,
  MapPinned,
  Route,
  Search,
  Sparkles,
  Timer,
  Umbrella,
  Wallet,
} from "lucide-react";

const stages = [
  {
    label: "理解目标",
    hint: "拆解地点、时间与偏好",
    detail: "把一句话目标整理成可执行约束",
    icon: Search,
  },
  {
    label: "读取环境",
    hint: "纳入城市与天气因素",
    detail: "晴雨、温度和风速会影响户外比例",
    icon: CloudSun,
  },
  {
    label: "筛选候选",
    hint: "匹配活动、餐饮和休息点",
    detail: "过滤预算、营业时间和可预约状态",
    icon: MapPinned,
  },
  {
    label: "平衡节奏",
    hint: "校准通勤距离与游玩强度",
    detail: "尽量让每一段路都顺手好走",
    icon: Compass,
  },
  {
    label: "生成方案",
    hint: "收束成可直接执行的行程",
    detail: "整理推荐依据、时间线和可替换卡片",
    icon: Route,
  },
];

const insightItems = [
  { label: "预算控量", value: "消费上限", icon: Wallet },
  { label: "天气纳入", value: "户外比例", icon: Umbrella },
  { label: "节奏校准", value: "通勤强度", icon: Timer },
];

const formatBudget = (data) => {
  if (!data?.budgetMin && !data?.budgetMax) return "";
  if (data.budgetMin && data.budgetMax) return `¥${data.budgetMin}-${data.budgetMax}`;
  return `¥${data.budgetMax || data.budgetMin}`;
};

const buildContextPills = (data) => [
  { label: "地点", value: data?.city ? `${data.city}${data.district ? ` · ${data.district}` : ""}` : "" },
  { label: "时间", value: data?.startHour && data?.endHour ? `${data.startHour}:00-${data.endHour}:00` : "" },
  { label: "人数", value: data?.people || "" },
  { label: "预算", value: formatBudget(data) },
].filter((item) => item.value);

export default function LoadingView({ data }) {
  const [current, setCurrent] = useState(0);
  const stage = stages[current];
  const StageIcon = stage.icon;
  const progress = Math.min(96, 20 + current * 19);

  const routeNodes = useMemo(() => (
    stages.map((item, index) => ({
      ...item,
      x: 14 + index * 18,
      y: index % 2 === 0 ? 44 : 58,
    }))
  ), []);

  const contextPills = useMemo(() => buildContextPills(data), [data]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrent((value) => Math.min(value + 1, stages.length - 1));
    }, 1050);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="relative flex min-h-screen min-h-[100svh] items-center justify-center overflow-hidden bg-cosmic px-4 py-5 sm:p-6">
      <div className="absolute inset-0 opacity-10 pattern-dots" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(123,47,255,0.14)_0%,rgba(13,13,26,0)_42%,rgba(0,245,212,0.08)_100%)]" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-neon-cyan/60 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-magenta/45 to-transparent" />

      <motion.main
        aria-live="polite"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="relative z-10 w-full max-w-xl"
      >
        <header className="mb-4 text-center sm:mb-5">
          <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-neon-cyan/25 bg-neon-cyan/10 px-3 py-1.5 text-xs font-black text-neon-cyan shadow-[0_0_28px_rgba(0,245,212,0.12)]">
            <Bot size={14} />
            美小团 AI 正在规划
          </div>
          <h2 className="font-outfit text-[2rem] font-black leading-tight text-white sm:text-4xl">
            正在生成专属行程
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm font-bold leading-relaxed text-white/55">
            同时校准地点、天气、预算和通勤节奏，稍等片刻就能看到完整安排。
          </p>
        </header>

        <section className="overflow-hidden rounded-[1.65rem] border border-white/10 bg-white/[0.055] shadow-[0_24px_80px_rgba(0,0,0,0.34)] backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="text-[11px] font-black text-white/35">当前步骤</p>
              <p className="mt-0.5 truncate text-sm font-black text-white">{stage.label}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-neon-yellow/25 bg-neon-yellow/10 px-3 py-1 text-xs font-black text-neon-yellow">
                {progress}%
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-cosmic/60 p-4">
              <div className="flex items-start gap-3">
                <motion.div
                  key={stage.label}
                  initial={{ scale: 0.88, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.24 }}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-neon-cyan/40 bg-neon-cyan/12 text-neon-cyan shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                >
                  <StageIcon size={21} />
                </motion.div>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-black text-white sm:text-lg">{stage.hint}</p>
                  <p className="mt-1 text-xs font-bold leading-relaxed text-white/45">{stage.detail}</p>
                </div>
              </div>

              <div className="relative mt-4 h-44 overflow-hidden rounded-2xl border border-white/10 bg-[#111123]/80 sm:h-48">
                <div className="absolute inset-0 opacity-50 pattern-checker" />
                <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <path
                    d="M 14 44 C 26 24, 38 72, 50 52 S 72 28, 86 48"
                    fill="none"
                    stroke="rgba(255,255,255,0.10)"
                    strokeWidth="1.5"
                  />
                  <motion.path
                    d="M 14 44 C 26 24, 38 72, 50 52 S 72 28, 86 48"
                    fill="none"
                    stroke="url(#loadingRouteGradient)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    pathLength="1"
                    initial={{ strokeDasharray: "0 1" }}
                    animate={{ strokeDasharray: `${Math.min(0.95, (current + 1) / stages.length)} 1` }}
                    transition={{ duration: 0.55, ease: "easeOut" }}
                  />
                  <defs>
                    <linearGradient id="loadingRouteGradient" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#00F5D4" />
                      <stop offset="54%" stopColor="#FFE600" />
                      <stop offset="100%" stopColor="#FF3AF2" />
                    </linearGradient>
                  </defs>
                </svg>

                <div className="absolute inset-0">
                  {routeNodes.map((node, index) => {
                    const Icon = node.icon;
                    const done = index < current;
                    const active = index === current;
                    return (
                      <motion.div
                        key={node.label}
                        className="absolute"
                        style={{ left: `${node.x}%`, top: `${node.y}%` }}
                        animate={{ scale: active ? 1.08 : 1, opacity: index <= current ? 1 : 0.35 }}
                        transition={{ duration: 0.25 }}
                      >
                        <div
                          className={`grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl border sm:h-11 sm:w-11 ${
                            done
                              ? "border-neon-cyan bg-neon-cyan text-cosmic"
                              : active
                                ? "border-neon-yellow bg-neon-yellow text-cosmic shadow-[0_0_30px_rgba(255,230,0,0.2)]"
                                : "border-white/10 bg-white/[0.06] text-white/35"
                          }`}
                        >
                          {done ? <Check size={18} strokeWidth={4} /> : <Icon size={18} />}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-[11px] font-black text-white/42">
                  <span>综合推演</span>
                  <span>{stage.label}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-neon-cyan via-neon-yellow to-magenta"
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.45, ease: "easeOut" }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-3 rounded-2xl border border-white/10 bg-cosmic/38 px-2 py-2.5">
              <p className="mb-2 px-1 text-[11px] font-black text-white/35">参与决策</p>
              <div className="grid grid-cols-3 divide-x divide-white/10">
                {insightItems.map((item, index) => {
                  const Icon = item.icon;
                  return (
                    <motion.div
                      key={item.label}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.06 * index }}
                      className="flex min-w-0 flex-col items-center px-1.5 py-1.5 text-center"
                    >
                      <Icon size={16} className="mb-1.5 text-neon-cyan" />
                      <p className="text-[11px] font-black leading-tight text-white">{item.label}</p>
                      <p className="mt-0.5 text-[10px] font-bold leading-tight text-white/42">{item.value}</p>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {contextPills.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {contextPills.map((item, index) => (
                  <span
                    key={item.label}
                    className={`min-w-0 rounded-2xl border border-neon-cyan/18 bg-neon-cyan/[0.065] px-3 py-2 text-left ${
                      contextPills.length % 2 === 1 && index === contextPills.length - 1 ? "col-span-2" : ""
                    }`}
                  >
                    <span className="block text-[10px] font-black text-neon-cyan/65">{item.label}</span>
                    <span className="mt-0.5 block truncate text-xs font-black text-white/62">{item.value}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-center text-xs font-bold leading-relaxed text-white/45">
              完成后直接进入行程卡片，摘要中会展示天气与预算校准。
            </div>
          </div>
        </section>
      </motion.main>
    </div>
  );
}
