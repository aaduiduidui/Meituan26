import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ACCENTS = {
  cyan: "focus-within:border-neon-cyan focus-within:ring-neon-cyan/20",
  magenta: "focus-within:border-magenta focus-within:ring-magenta/20",
  yellow: "focus-within:border-neon-yellow focus-within:ring-neon-yellow/20",
  orange: "focus-within:border-neon-orange focus-within:ring-neon-orange/20",
  purple: "focus-within:border-neon-purple focus-within:ring-neon-purple/20",
};

export default function SelectField({
  label,
  value,
  placeholder,
  options = [],
  onChange,
  disabled = false,
  loading = false,
  accent = "cyan",
  icon: Icon,
  className,
}) {
  const normalizedOptions = options
    .map((option) => typeof option === "string" ? { value: option, label: option } : option)
    .filter((option) => option?.value);
  const isDisabled = disabled || loading || normalizedOptions.length === 0;

  return (
    <div
      className={cn(
        "group relative block rounded-2xl border-2 border-white/10 bg-cosmic/45 px-3 py-2.5 transition-all duration-200 sm:px-3 sm:py-2.5",
        "hover:border-white/25 hover:bg-white/[0.07] focus-within:ring-4",
        ACCENTS[accent],
        isDisabled && "cursor-not-allowed opacity-55 hover:border-white/10 hover:bg-cosmic/45",
        className
      )}
    >
      <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-white/45">
        {Icon && <Icon size={13} />}
        {label}
      </span>
      <Select
        value={value}
        onValueChange={onChange}
        disabled={isDisabled}
      >
        <SelectTrigger
          aria-label={label}
          className="mt-1 h-8 border-0 bg-transparent p-0 text-sm font-black text-white shadow-none ring-0 focus:ring-0 focus:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-100 sm:h-7 [&>span]:line-clamp-1"
        >
          {loading ? (
            <span className="inline-flex items-center gap-2 text-white/55">
              <Loader2 size={15} className="animate-spin" /> 加载中
            </span>
          ) : (
            <SelectValue placeholder={placeholder} />
          )}
        </SelectTrigger>
        <SelectContent
          position="popper"
          sideOffset={8}
          className="z-[80] max-h-[min(18rem,70vh)] rounded-2xl border border-white/10 bg-[#140F25]/95 p-1.5 text-white shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl"
        >
          {normalizedOptions.map((item) => (
            <SelectItem
              key={item.value}
              value={item.value}
              className="h-9 rounded-xl pl-8 pr-3 text-sm font-bold text-white/80 outline-none focus:bg-neon-cyan/15 focus:text-neon-cyan data-[state=checked]:bg-neon-cyan data-[state=checked]:text-cosmic"
            >
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
