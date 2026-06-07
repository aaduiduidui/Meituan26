const FloatingShapes = () => {
  const shapes = [
    { style: { top: "10%", left: "5%" }, className: "w-8 h-8 rounded-full bg-magenta animate-float" },
    { style: { top: "18%", right: "8%" }, className: "w-10 h-10 rotate-45 bg-neon-yellow animate-wiggle" },
    { style: { top: "65%", left: "4%" }, className: "w-6 h-6 rounded-full bg-neon-cyan animate-bounce-subtle" },
    { style: { top: "85%", right: "12%" }, className: "w-12 h-12 rounded-xl bg-neon-orange animate-float-reverse" },
    { style: { top: "45%", right: "6%" }, className: "w-9 h-9 rounded-full bg-neon-purple animate-spin-slow" },
    { style: { top: "30%", left: "12%" }, className: "w-5 h-5 rounded-full bg-neon-cyan animate-bounce-subtle" },
  ];

  return (
    <div className="pointer-events-none absolute inset-0 hidden overflow-hidden sm:block">
      {shapes.map((s, i) => (
        <div key={i} className={`absolute ${s.className}`} style={s.style} />
      ))}
    </div>
  );
};

export default FloatingShapes;
