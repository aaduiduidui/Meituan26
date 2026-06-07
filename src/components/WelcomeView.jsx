import { motion } from "framer-motion";
import FloatingShapes from "./FloatingShapes";
import UserInputForm from "./UserInputForm";

const WelcomeView = ({ onSubmit, isLoading, formDraft, onDraftChange }) => (
  <div className="relative min-h-screen bg-cosmic flex flex-col items-center justify-start overflow-hidden px-3 py-5 sm:justify-center sm:p-6">
    <div className="absolute inset-0 opacity-10 pattern-dots" />
    <div className="absolute inset-0 opacity-5 pattern-stripes" />
    <FloatingShapes />

    <motion.div 
      initial={{ opacity: 0, y: 20 }} 
      animate={{ opacity: 1, y: 0 }} 
      className="relative z-10 w-full max-w-xl"
    >
      <div className="mb-5 text-center sm:mb-8">
        <h1 
          className="neo-title-shadow mb-3 font-outfit text-[2.65rem] font-black uppercase leading-[0.92] tracking-normal text-white sm:text-5xl sm:tracking-tighter md:text-6xl"
        >
          周末闲时规划局
        </h1>
        <p className="px-2 font-dm text-sm font-bold leading-relaxed text-neon-cyan sm:text-lg">
          🤖 美小团 AI 为你的周末注入灵感 ✨
        </p>
      </div>
      
      <div className="rounded-[1.35rem] border-2 border-magenta/80 bg-cosmic-muted/60 p-3 shadow-[0_16px_42px_rgba(255,58,242,0.22)] backdrop-blur-md sm:rounded-3xl sm:border-4 sm:p-6 sm:shadow-[8px_8px_0_#FF3AF2,16px_16px_0_#7B2FFF]">
        <UserInputForm
          onSubmit={onSubmit}
          isLoading={isLoading}
          initialDraft={formDraft}
          onDraftChange={onDraftChange}
        />
      </div>
      
      <p className="mt-4 text-center text-[11px] font-bold text-white/30 sm:text-xs">
        基于美小团AI助手 + 本地智能引擎 💫
      </p>
    </motion.div>
  </div>
);

export default WelcomeView;
