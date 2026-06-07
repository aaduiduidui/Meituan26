import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import WelcomeView from "@/components/WelcomeView";
import LoadingView from "@/components/LoadingView";
import PlanView from "@/components/PlanView";
import ResultModal from "@/components/ResultModal";
import { generatePlan, regenerateStep } from "@/lib/planner";

const Index = () => {
  const [formDraft, setFormDraft] = useState(null);
  const [formData, setFormData] = useState(null);
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [replacingStepIndex, setReplacingStepIndex] = useState(null);

  const handleSubmit = async (data) => {
    setFormData(data);
    setLoading(true);
    
    try {
      // 异步调用 AI 或本地算法生成行程
      const result = await generatePlan(data);
      
      if (result) {
        setPlan(result);
        toast.success(data.useAI ? "🤖 AI 行程生成成功！" : "📦 本地行程匹配成功！");
      } else {
        toast.error("未找到完全匹配的活动，建议放宽预算或时间");
        setFormData(null);
      }
    } catch (error) {
      console.error("行程生成失败:", error);
      toast.error("行程生成失败: " + (error.message || "未知错误"));
      setFormData(null);
    } finally {
      setLoading(false);
    }
  };

  const handleReplaceStep = async (stepIndex, reason) => {
    if (!plan || replacingStepIndex !== null) return;
    
    setReplacingStepIndex(stepIndex);
    const reasonText = reason === "visited" ? "已去过" : "没兴趣";
    
    try {
      toast.info(`正在为您更换"${plan.steps[stepIndex].title}"...`);
      const newPlan = await regenerateStep(plan, stepIndex, reason);
      setPlan(newPlan);
      toast.success(`✅ 已更换为"${newPlan.steps[stepIndex].title}"`);
    } catch (error) {
      console.error("更换地点失败:", error);
      toast.error("更换失败: " + (error.message || "请稍后重试"));
    } finally {
      setReplacingStepIndex(null);
    }
  };

  const handleConfirm = () => {
    setShowResult(true);
    toast.info("已确认方案，开始执行安排");
  };

  const handleReset = () => {
    setFormData(null);
    setPlan(null);
    setShowResult(false);
    setReplacingStepIndex(null);
  };

  return (
    <AnimatePresence mode="wait">
      {!formData && (
        <motion.div key="welcome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <WelcomeView
            onSubmit={handleSubmit}
            isLoading={loading}
            formDraft={formDraft}
            onDraftChange={setFormDraft}
          />
        </motion.div>
      )}
      {formData && loading && (
        <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <LoadingView data={formData} />
        </motion.div>
      )}
      {formData && !loading && plan && (
        <motion.div key="plan" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button 
            onClick={handleReset} 
            className="fixed left-3 top-3 z-50 rounded-full border-2 border-white/25 bg-cosmic-muted/90 px-3 py-1.5 text-xs font-black text-white transition-all hover:border-neon-cyan hover:text-neon-cyan sm:left-4 sm:top-4 sm:border-4 sm:px-5 sm:py-2 sm:text-sm"
          >
            ← 重新规划
          </button>
          <PlanView 
            plan={plan} 
            onShare={() => toast.info("分享功能模拟")} 
            onConfirm={handleConfirm}
            onReplaceStep={handleReplaceStep}
            replacingStepIndex={replacingStepIndex}
          />
          <ResultModal 
            open={showResult} 
            plan={plan} 
            onClose={() => setShowResult(false)} 
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default Index;
