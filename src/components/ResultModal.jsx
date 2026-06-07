import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, CalendarCheck, Check, CheckCircle, Clock, Loader2, MapPinned, MessageCircle, RefreshCw, Send, Ticket, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { buildExecutionActions, buildRestaurantRepairActions, buildTicketRepairActions, buildTimeConflictRepairActions, executeMockAction } from "@/mock/executionTools";

const normalizeTitle = (title = "") => title.trim().toLowerCase();

function getUniqueSteps(steps = []) {
  const seen = new Set();
  return steps.filter((step) => {
    const key = normalizeTitle(step.title);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getStepReplacements(actions = []) {
  return actions
    .filter((action) => action.repairAttempt && action.status === "success" && action.replacesTarget && action.target)
    .map((action) => ({
      from: normalizeTitle(action.replacesTarget),
      to: action.target,
    }));
}

function buildShareText(plan, actions = []) {
  const replacements = getStepReplacements(actions);
  const steps = getUniqueSteps(plan.steps).map((step) => {
    const replacement = replacements.find((item) => normalizeTitle(step.title) === item.from);
    if (replacement) {
      return { ...step, title: replacement.to };
    }
    return step;
  });
  if (!steps.length) return "行程已经安排好了～";

  const startTime = steps[0].time || plan.steps?.[0]?.time || "";
  const routeSteps = steps;
  const routeText = routeSteps.length > 1
    ? `路线是${routeSteps.map((step) => step.title).join(" → ")}`
    : `先去${routeSteps[0].title}`;
  const mealStep = steps.find((step) => step.category === "晚餐" || step.category === "餐饮");
  const mealIncluded = mealStep && routeSteps.some((step) => normalizeTitle(step.title) === normalizeTitle(mealStep.title));
  const mealText = mealStep && !mealIncluded ? `，餐饮安排在${mealStep.title}` : "";

  return `搞定了！${startTime ? `${startTime}出发，` : ""}${routeText}${mealText}，都安排好了～`;
}

const ResultModal = ({ open, plan, onClose }) => {
  const [actions, setActions] = useState([]);
  
  const terminalStatuses = new Set(["success", "failed"]);
  const shareText = useMemo(() => plan ? buildShareText(plan, actions) : "", [plan, actions]);
  const completedCount = actions.filter((action) => terminalStatuses.has(action.status)).length;
  const allDone = actions.length > 0 && completedCount === actions.length;
  const shareContact = actions.find((action) => action.type === "message")?.target || "小张";
  const messageSent = actions.some((action) => action.type === "message" && action.status === "success");

  useEffect(() => {
    if (!open || !plan) return undefined;

    let cancelled = false;
    const initialActions = buildExecutionActions(plan);
    setActions(initialActions);

    async function run() {
      const queue = [...initialActions];
      while (queue.length) {
        const action = queue.shift();
        if (cancelled) return;
        setActions((current) => current.map((item) =>
          item.id === action.id ? { ...item, status: "running" } : item
        ));

        const result = await executeMockAction(action);
        if (cancelled) return;
        setActions((current) => current.map((item) =>
          item.id === action.id ? result : item
        ));

        if (result.failureType === "no_seats") {
          const repairActions = buildRestaurantRepairActions(result);
          queue.unshift(...repairActions);
          setActions((current) => {
            const actionIndex = current.findIndex((item) => item.id === result.id);
            if (actionIndex < 0) return [...current, ...repairActions];
            return [
              ...current.slice(0, actionIndex + 1),
              ...repairActions,
              ...current.slice(actionIndex + 1),
            ];
          });
        }

        if (result.failureType === "no_tickets") {
          const repairActions = buildTicketRepairActions(result);
          queue.unshift(...repairActions);
          setActions((current) => {
            const actionIndex = current.findIndex((item) => item.id === result.id);
            if (actionIndex < 0) return [...current, ...repairActions];
            return [
              ...current.slice(0, actionIndex + 1),
              ...repairActions,
              ...current.slice(actionIndex + 1),
            ];
          });
        }

        if (result.failureType === "time_conflict") {
          const repairActions = buildTimeConflictRepairActions(result);
          queue.unshift(...repairActions);
          setActions((current) => {
            const actionIndex = current.findIndex((item) => item.id === result.id);
            if (actionIndex < 0) return [...current, ...repairActions];
            return [
              ...current.slice(0, actionIndex + 1),
              ...repairActions,
              ...current.slice(actionIndex + 1),
            ];
          });
        }
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [open, plan]);

  if (!open || !plan) return null;

  const iconForAction = (action) => {
    if (action.status === "running") return <Loader2 size={16} className="animate-spin" />;
    if (isRepairAction(action)) return <RefreshCw size={16} />;
    if (action.status === "success") return <CheckCircle size={16} />;
    if (action.status === "failed") return <AlertTriangle size={16} />;
    const icons = {
      reservation: <CalendarCheck size={16} />,
      queue: <Users size={16} />,
      ticket: <Ticket size={16} />,
      route: <MapPinned size={16} />,
      visit: <Check size={16} />,
      message: <Send size={16} />,
      repair: <RefreshCw size={16} />,
    };
    return icons[action.type] || <Clock size={16} />;
  };

  const isRepairAction = (action) => action.type === "repair" || action.repairAttempt;
  const repairLabel = (action) => {
    if (action.repairKind === "activity") return "智能换场";
    if (action.repairKind === "time") return "智能调时";
    return "智能改约";
  };

  const actionTone = (action) => {
    if (action.repairKind === "time") return "relative overflow-hidden border-violet-300 bg-violet-300/20 shadow-[0_0_18px_rgba(196,181,253,0.35)]";
    if (action.repairKind === "activity") return "relative overflow-hidden border-sky-300 bg-sky-300/20 shadow-[0_0_18px_rgba(125,211,252,0.35)]";
    if (isRepairAction(action)) return "relative overflow-hidden border-lime-300 bg-lime-300/20 shadow-[0_0_18px_rgba(190,242,100,0.35)]";
    if (action.status === "success") return "border-neon-cyan bg-neon-cyan/10";
    if (action.status === "failed") return "border-neon-orange bg-neon-orange/10";
    if (action.status === "running") return "border-neon-yellow bg-neon-yellow/10";
    return "border-white/10 bg-white/5";
  };

  const iconTone = (action) => {
    if (action.repairKind === "time") return "border-violet-200 bg-violet-300 text-cosmic shadow-[0_0_14px_rgba(196,181,253,0.65)]";
    if (action.repairKind === "activity") return "border-sky-200 bg-sky-300 text-cosmic shadow-[0_0_14px_rgba(125,211,252,0.65)]";
    if (isRepairAction(action)) return "border-lime-200 bg-lime-300 text-cosmic shadow-[0_0_14px_rgba(190,242,100,0.65)]";
    if (action.status === "success") return "border-neon-cyan text-neon-cyan";
    if (action.status === "failed") return "border-neon-orange text-neon-orange";
    if (action.status === "running") return "border-neon-yellow text-neon-yellow";
    return "border-white/20 text-white/45";
  };

  return (
    <AnimatePresence>
      <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.div className="max-h-[92vh] w-full max-w-sm overflow-y-auto rounded-3xl border-2 border-magenta bg-cosmic-muted p-4 shadow-[0_24px_70px_rgba(255,58,242,0.32)] sm:max-h-[90vh] sm:border-4 sm:p-6 sm:shadow-[0_0_40px_rgba(255,58,242,0.6),8px_8px_0_#FFE600,16px_16px_0_#FF3AF2]" initial={{ y: 100 }} animate={{ y: 0 }} exit={{ y: 100 }}>
          <div className="mb-5 text-center sm:mb-6">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-magenta to-neon-purple animate-pulse-glow sm:h-20 sm:w-20 sm:border-4">
              {allDone ? <CheckCircle className="text-white" size={40} strokeWidth={3} /> : <Loader2 className="text-white animate-spin" size={40} strokeWidth={3} />}
            </div>
            <h3 className="neo-title-shadow-soft font-outfit text-2xl font-black uppercase text-white sm:text-3xl">
              {allDone ? "行程已安排完毕" : "正在执行行程"}
            </h3>
            <p className="text-sm font-bold text-neon-cyan mt-2">
              {completedCount}/{actions.length || 1} 个动作已完成
            </p>
          </div>

          <div className="mb-6 space-y-2">
            {actions.map((action) => (
              <div key={action.id} className={`rounded-2xl border-2 px-3 py-2 ${actionTone(action)}`}>
                {isRepairAction(action) && (
                  <div className={`absolute inset-y-0 left-0 w-1.5 ${action.repairKind === "time" ? "bg-violet-300" : action.repairKind === "activity" ? "bg-sky-300" : "bg-lime-300"}`} />
                )}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {isRepairAction(action) && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-black text-cosmic ${action.repairKind === "time" ? "bg-violet-300" : action.repairKind === "activity" ? "bg-sky-300" : "bg-lime-300"}`}>
                          {repairLabel(action)}
                        </span>
                      )}
                      <p className="min-w-0 truncate text-sm font-black text-white">{action.title} · {action.target}</p>
                    </div>
                    <p className="text-xs text-white/55 font-bold mt-1 leading-relaxed">{action.detail}</p>
                  </div>
                  <span className={`shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-full border-2 ${iconTone(action)}`}>
                    {iconForAction(action)}
                  </span>
                </div>
                {action.result && (
                  <p className="mt-2 text-[11px] text-neon-yellow font-black">凭证 {action.result}</p>
                )}
              </div>
            ))}
          </div>

          <div className="mb-6 overflow-hidden rounded-3xl border border-white/10 bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-cosmic/35 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-2xl bg-neon-cyan/12 text-neon-cyan">
                  <MessageCircle size={16} />
                </span>
                <div>
                  <p className="text-sm font-black text-white">分享文案</p>
                  <p className="text-[11px] font-bold text-white/40">
                    {messageSent ? `已通过执行动作发送给${shareContact}` : `执行完成后发送给${shareContact}`}
                  </p>
                </div>
              </div>
              {allDone && (
                <span className="rounded-full border border-neon-cyan/20 bg-neon-cyan/10 px-2 py-1 text-[10px] font-black text-neon-cyan">
                  {messageSent ? "已发送" : "已生成"}
                </span>
              )}
            </div>
            <div className="p-4">
              <p className="rounded-2xl bg-cosmic/45 px-3 py-3 text-sm font-bold leading-relaxed text-white/80">
                {shareText}
              </p>
            </div>
          </div>

          <div className="flex gap-2 sm:gap-3">
            <Button variant="outline" className="h-11 flex-1 rounded-2xl border border-white/20 bg-white/[0.06] text-sm font-black text-white shadow-none transition-all hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/10 hover:text-white active:translate-y-0 sm:h-12" onClick={onClose}>关闭</Button>
            <Button 
              disabled={!allDone}
              className="group relative h-11 flex-1 overflow-hidden rounded-2xl border border-neon-yellow/35 bg-cosmic text-sm font-black text-white shadow-[0_14px_36px_rgba(255,58,242,0.20)] transition-all duration-300 hover:-translate-y-0.5 hover:border-neon-yellow/70 hover:shadow-[0_18px_48px_rgba(255,58,242,0.28)] active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:border-neon-yellow/35 sm:h-12"
              onClick={onClose}
            >
              <span className="absolute inset-0 bg-gradient-to-r from-magenta via-neon-purple to-neon-cyan opacity-95 transition-opacity group-hover:opacity-100" />
              <span className="absolute inset-[2px] rounded-[14px] bg-cosmic/55" />
              <span className="relative inline-flex items-center gap-2">
                {allDone ? <Check size={18} /> : <Loader2 size={18} className="animate-spin" />}
                {allDone ? "完成" : "执行中"}
              </span>
            </Button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default ResultModal;
