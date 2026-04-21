/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Square, RotateCcw, Info, Zap, Beaker, Lightbulb, Fan,
  FlaskConical, Plug, Settings2, Power, Trash2, CheckCircle2, Circle
} from 'lucide-react';

type SolutionType = 'hcl' | 'naoh' | 'water' | 'glucose' | 'alcohol';

interface SolutionConfig {
  id: SolutionType;
  name: string;
  type: 'strong_electrolyte' | 'weak_electrolyte' | 'nonelectrolyte';
  ionPosName: string;
  ionNegName: string;
  moleculeName?: string;
  color: string;
  darkColor: string;
  explanation: string;
}

const SOLUTIONS: Record<SolutionType, SolutionConfig> = {
  hcl: { id: 'hcl', name: 'hydrochloric acid', type: 'strong_electrolyte', ionPosName: 'H⁺', ionNegName: 'Cl⁻', color: 'rgba(214, 234, 248, 0.5)', darkColor: 'rgba(174, 214, 241, 0.7)', explanation: 'HCl is a strong acid that dissociates completely into H⁺ and Cl⁻ ions in water. These free-moving charged particles allow an electric current to flow strongly.' },
  naoh: { id: 'naoh', name: 'sodium hydroxide', type: 'strong_electrolyte', ionPosName: 'Na⁺', ionNegName: 'OH⁻', color: 'rgba(235, 222, 240, 0.5)', darkColor: 'rgba(215, 189, 226, 0.7)', explanation: 'NaOH is a strong base that dissociates completely into Na⁺ and OH⁻ ions. The abundance of mobile ions makes it a very strong conductor of electricity.' },
  water: { id: 'water', name: 'distilled water', type: 'weak_electrolyte', ionPosName: 'H⁺', ionNegName: 'OH⁻', color: 'rgba(234, 250, 241, 0.4)', darkColor: 'rgba(171, 235, 198, 0.6)', explanation: 'Pure distilled water produces very few ions (auto-ionization into H⁺ and OH⁻). Because there are hardly any charged particles, it is a poor conductor.' },
  glucose: { id: 'glucose', name: 'glucose solution', type: 'nonelectrolyte', ionPosName: '', ionNegName: '', moleculeName: 'C₆H₁₂O₆', color: 'rgba(252, 243, 207, 0.5)', darkColor: 'rgba(249, 231, 159, 0.7)', explanation: 'Glucose dissolves as entire neutral molecules rather than breaking apart into ions. Without charged particles, the solution cannot conduct electricity.' },
  alcohol: { id: 'alcohol', name: 'alcohol solution', type: 'nonelectrolyte', ionPosName: '', ionNegName: '', moleculeName: 'C₂H₅OH', color: 'rgba(250, 229, 211, 0.5)', darkColor: 'rgba(245, 203, 167, 0.7)', explanation: 'Alcohol dissolves as neutral molecules intact. It lacks the free mobile charged particles needed to complete the electrical circuit.' }
};

interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: 'pos' | 'neg' | 'neutral';
  label: string;
  color: string;
  shape: 'circle' | 'pill';
}

const LIQUID_BOUNDS = { minX: 104, maxX: 296, minY: 290, maxY: 440 };

export default function App() {
  // Sandbox Interactive States
  const [solutionId, setSolutionId] = useState<SolutionType | null>(null);
  const [fillLevel, setFillLevel] = useState(0); // 0.0 to 1.0
  const [electrodesPlaced, setElectrodesPlaced] = useState(false);
  const [outputDevice, setOutputDevice] = useState<'bulb' | 'fan' | null>(null);
  const [devicePos, setDevicePos] = useState({ x: 200, y: 250 });
  const [isDraggingDevice, setIsDraggingDevice] = useState(false);
  const dragStartOffset = useRef({ x: 0, y: 0 });
  const [wiresConnected, setWiresConnected] = useState(false);
  const [switchClosed, setSwitchClosed] = useState(false);
  
  // Drag and Drop States
  const [draggedItemType, setDraggedItemType] = useState<'solution' | 'electrodes' | 'wires' | 'device' | null>(null);
  const [draggedSolutionId, setDraggedSolutionId] = useState<SolutionType | null>(null);
  const [isHoveringBeaker, setIsHoveringBeaker] = useState(false);
  const [isHoveringCircuit, setIsHoveringCircuit] = useState(false);
  const [isPouring, setIsPouring] = useState(false);

  const [showExplanation, setShowExplanation] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animFrameRef = useRef<number | null>(null);

  const handlePointerDownDevice = (e: React.PointerEvent) => {
    e.stopPropagation();
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const xRatio = 400 / rect.width;
    const yRatio = 500 / rect.height;
    
    dragStartOffset.current = {
      x: (e.clientX - rect.left) * xRatio - devicePos.x,
      y: (e.clientY - rect.top) * yRatio - devicePos.y,
    };
    setIsDraggingDevice(true);
    (e.target as Element).setPointerCapture(e.pointerId);
  };

  const handlePointerMoveDevice = (e: React.PointerEvent) => {
    if (!isDraggingDevice) return;
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const xRatio = 400 / rect.width;
    const yRatio = 500 / rect.height;
    
    let newX = (e.clientX - rect.left) * xRatio - dragStartOffset.current.x;
    let newY = (e.clientY - rect.top) * yRatio - dragStartOffset.current.y;
    
    // Bounds check near beaker area
    newX = Math.max(50, Math.min(newX, 350));
    newY = Math.max(150, Math.min(newY, 480));
    
    setDevicePos({ x: newX, y: newY });
  };

  const handlePointerUpDevice = (e: React.PointerEvent) => {
    setIsDraggingDevice(false);
    (e.target as Element).releasePointerCapture(e.pointerId);
  };

  const solution = solutionId ? SOLUTIONS[solutionId] : null;

  // Derived state
  const isCircuitActive = fillLevel >= 0.9 && electrodesPlaced && outputDevice !== null && wiresConnected && switchClosed && solution !== null;
  const isCircuitActiveRef = useRef(false);
  
  useEffect(() => {
    isCircuitActiveRef.current = isCircuitActive;
  }, [isCircuitActive]);

  const bulbValue = !isCircuitActive || !solution ? 0 : 
                    solution.type === 'strong_electrolyte' ? 0.8 : 
                    solution.type === 'weak_electrolyte' ? 0.3 : 0;
  
  const bulbStatus = !isCircuitActive ? 'OFF' : bulbValue > 0.5 ? 'BRIGHT' : bulbValue > 0 ? 'DIM' : 'OFF';

  const handlePourSolution = (id: SolutionType) => {
    if (solutionId === id && fillLevel === 1) return; // Already poured
    
    setSolutionId(id);
    setSwitchClosed(false);
    particlesRef.current = [];
    setFillLevel(0);
    setShowExplanation(false);
    setIsPouring(true);

    let level = 0;
    const pourInterval = setInterval(() => {
      level += 0.04;
      if (level >= 1) {
        level = 1;
        clearInterval(pourInterval);
        setIsPouring(false);
        initParticles(id, 5);
      }
      setFillLevel(level);
    }, 40);
  };

  const handleClear = () => {
    setSolutionId(null);
    setFillLevel(0);
    setElectrodesPlaced(false);
    setOutputDevice(null);
    setWiresConnected(false);
    setSwitchClosed(false);
    setShowExplanation(false);
    setIsPouring(false);
    particlesRef.current = [];
  };

  const initParticles = (solId: SolutionType, conc: number) => {
    const sol = SOLUTIONS[solId];
    const newParticles: Particle[] = [];
    
    let count = 0;
    if (sol.type === 'strong_electrolyte') count = Math.max(4, Math.floor(conc * 2.5));
    else if (sol.type === 'weak_electrolyte') count = Math.max(1, Math.floor(conc / 3));
    else count = Math.max(4, Math.floor(conc * 2.2));

    let idCounter = 0;
    for (let i = 0; i < count; i++) {
      if (sol.type !== 'nonelectrolyte') {
        newParticles.push({
          id: idCounter++,
          x: LIQUID_BOUNDS.minX + 8 + Math.random() * (LIQUID_BOUNDS.maxX - LIQUID_BOUNDS.minX - 16),
          y: LIQUID_BOUNDS.minY + 8 + Math.random() * (LIQUID_BOUNDS.maxY - LIQUID_BOUNDS.minY - 16),
          vx: (Math.random() - 0.5) * 0.5,
          vy: (Math.random() - 0.5) * 0.5,
          type: 'pos',
          label: sol.ionPosName,
          color: '#ef4444',
          shape: 'circle'
        });
        newParticles.push({
          id: idCounter++,
          x: LIQUID_BOUNDS.minX + 8 + Math.random() * (LIQUID_BOUNDS.maxX - LIQUID_BOUNDS.minX - 16),
          y: LIQUID_BOUNDS.minY + 8 + Math.random() * (LIQUID_BOUNDS.maxY - LIQUID_BOUNDS.minY - 16),
          vx: (Math.random() - 0.5) * 0.5,
          vy: (Math.random() - 0.5) * 0.5,
          type: 'neg',
          label: sol.ionNegName,
          color: '#3b82f6',
          shape: 'circle'
        });
      } else {
        newParticles.push({
          id: idCounter++,
          x: LIQUID_BOUNDS.minX + 16 + Math.random() * (LIQUID_BOUNDS.maxX - LIQUID_BOUNDS.minX - 32),
          y: LIQUID_BOUNDS.minY + 8 + Math.random() * (LIQUID_BOUNDS.maxY - LIQUID_BOUNDS.minY - 16),
          vx: (Math.random() - 0.5) * 0.5,
          vy: (Math.random() - 0.5) * 0.5,
          type: 'neutral',
          label: sol.moleculeName || '',
          color: '#f8fafc',
          shape: 'pill'
        });
      }
    }
    particlesRef.current = newParticles;
  };

  // Main Physics Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      particlesRef.current.forEach(p => {
        // Heat Map / Brownian
        p.vx += (Math.random() - 0.5) * 0.25;
        p.vy += (Math.random() - 0.5) * 0.25;

        // Electric field
        if (isCircuitActiveRef.current) {
          if (p.type === 'pos') {
            if (p.x > 150) p.vx -= 0.2;
            if (p.x < 130) p.vx += 0.2;
          } else if (p.type === 'neg') {
            if (p.x < 250) p.vx += 0.2;
            if (p.x > 270) p.vx -= 0.2;
          }
        }

        p.vx *= 0.92;
        p.vy *= 0.92;
        p.x += p.vx;
        p.y += p.vy;

        // Bounds
        if (p.x < LIQUID_BOUNDS.minX + 8) { p.x = LIQUID_BOUNDS.minX + 8; p.vx *= -0.5; }
        if (p.x > LIQUID_BOUNDS.maxX - 8) { p.x = LIQUID_BOUNDS.maxX - 8; p.vx *= -0.5; }
        if (p.y < LIQUID_BOUNDS.minY + 8) { p.y = LIQUID_BOUNDS.minY + 8; p.vy *= -0.5; }
        if (p.y > LIQUID_BOUNDS.maxY - 8) { p.y = LIQUID_BOUNDS.maxY - 8; p.vy *= -0.5; }

        // Render Particle
        ctx.beginPath();
        if (p.shape === 'pill') {
          const w = 45; const h = 20;
          if (ctx.roundRect) ctx.roundRect(p.x - w/2, p.y - h/2, w, h, 10);
          else ctx.rect(p.x - w/2, p.y - h/2, w, h);
          ctx.fillStyle = '#1e293b'; ctx.fill();
          ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = '#f8fafc'; ctx.font = '10px Inter, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(p.label, p.x, p.y + 1);
        } else {
          ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
          ctx.fillStyle = p.type === 'pos' ? '#ef4444' : '#3b82f6'; ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.font = 'bold 11px Inter, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(p.label, p.x, p.y + 1);
        }
      });

      animFrameRef.current = requestAnimationFrame(draw);
    };

    animFrameRef.current = requestAnimationFrame(draw);
    return () => { if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
  }, []); 

  const liquidTopY = 445 - (155 * fillLevel);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0a0e17] flex flex-col font-sans text-slate-200 selection:bg-indigo-500/30">
      
      {/* HEADER */}
      <header className="flex-none px-4 py-3 bg-[#111827] border-b border-indigo-500/20 flex items-center justify-between shadow-md z-50">
        <div className="flex items-center gap-3">
          <div className="p-1.5 md:p-2 bg-indigo-500/20 border border-indigo-500/30 rounded-xl shadow-[0_0_15px_rgba(99,102,241,0.2)]">
            <Beaker className="w-5 h-5 md:w-6 md:h-6 text-indigo-400" />
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-400 tracking-tight leading-tight lowercase">
              interactive conductivity lab
            </h1>
            <p className="text-[10px] md:text-xs text-indigo-200/60 font-medium tracking-wide lowercase">
              student sandbox mode
            </p>
          </div>
        </div>
        <button 
          onClick={handleClear}
          className="flex items-center gap-1.5 px-3 py-1.5 md:px-4 md:py-2 text-xs md:text-sm font-semibold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 rounded-xl transition-all border border-rose-500/20 shadow-[0_0_10px_rgba(244,63,94,0.1)] lowercase"
        >
          <Trash2 className="w-4 h-4" /> reset lab
        </button>
      </header>

      <main className="flex-1 w-full max-w-[1800px] mx-auto p-2 md:p-3 lg:p-4 flex flex-col md:flex-row gap-3 lg:gap-4 overflow-hidden min-h-0">
        {/* LEFT: Lab Inventory & Tools (Colorful Scrolling Sidebar) */}
        <section className="flex-none w-full md:w-[110px] lg:w-[120px] h-[120px] md:h-full bg-gradient-to-b from-[#1e1b4b] via-[#312e81] to-[#1e1b4b] rounded-2xl flex md:flex-col items-center p-2 md:py-4 overflow-x-auto md:overflow-x-hidden md:overflow-y-auto modern-scrollbar-dark shadow-[inset_-2px_0_10px_rgba(0,0,0,0.5)] border border-indigo-500/40 shrink-0 z-20">
          
          {/* Top Brand/Icon Area (Hidden on mobile row) */}
          <div className="w-12 h-12 bg-white/10 text-white rounded-2xl hidden md:flex items-center justify-center mb-1 shadow-inner relative group cursor-default shrink-0">
            <Beaker className="w-6 h-6" />
          </div>
          <span className="text-[10px] text-indigo-300/60 font-bold uppercase tracking-widest mb-3 hidden md:block shrink-0">Parts</span>
          <div className="w-8 h-[2px] bg-white/10 rounded-full my-2 hidden md:block shrink-0" />

          {/* Reagents (Bottles) */}
          <div className="flex flex-row md:flex-col items-center gap-2 md:gap-4 h-full md:h-auto md:w-full shrink-0">
            {(Object.keys(SOLUTIONS) as SolutionType[]).map(key => {
              const sol = SOLUTIONS[key];
              const isActive = solutionId === key;
              return (
                <div
                  key={key}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('type', 'solution');
                    e.dataTransfer.setData('solutionId', key);
                    setDraggedItemType('solution');
                    setDraggedSolutionId(key);
                  }}
                  onDragEnd={() => {
                    setDraggedItemType(null);
                    setDraggedSolutionId(null);
                    setIsHoveringBeaker(false);
                  }}
                  className={`w-full flex flex-col items-center justify-center transition-all duration-200 cursor-grab active:cursor-grabbing group ${
                    isActive 
                      ? 'opacity-30 pointer-events-none' 
                      : 'hover:scale-105'
                  }`}
                >
                  <div className={`w-14 h-14 flex items-center justify-center rounded-2xl transition-all duration-200 ${isActive ? 'bg-black/20' : 'bg-black/20 group-hover:bg-blue-500/40 shadow-inner group-hover:shadow-[0_0_15px_rgba(59,130,246,0.5)] border border-white/5'}`}>
                    <svg width="24" height="32" viewBox="0 0 24 32" className="pointer-events-none scale-100">
                      <path d="M 8 12 L 16 12 L 21 26 A 2 2 0 0 1 19 30 L 5 30 A 2 2 0 0 1 3 26 Z" fill={sol.darkColor} opacity="0.9" />
                      <path d="M 9 2 L 15 2 L 15 8 L 23 26 A 3 3 0 0 1 20 31 L 4 31 A 3 3 0 0 1 1 26 L 9 8 Z" fill="rgba(255,255,255,0.4)" stroke="#000000" strokeWidth="1.5" />
                      <rect x="8" y="1" width="8" height="4" fill="#cbd5e1" rx="1" stroke="#000000" strokeWidth="1" />
                    </svg>
                  </div>
                  <span className="text-[10px] text-white/80 font-medium text-center mt-1.5 leading-tight tracking-wide px-1">
                    {sol.name.replace(' solution', '')}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="w-8 h-[2px] bg-white/10 rounded-full my-4 hidden md:block shrink-0" />

          {/* Apparatus */}
          <div className="flex flex-row md:flex-col items-center gap-2 md:gap-4 h-full md:h-auto md:w-full md:mb-auto md:pb-4 shrink-0">
            <div 
              draggable={!electrodesPlaced}
              onDragStart={(e) => {
                e.dataTransfer.setData('type', 'electrodes');
                setDraggedItemType('electrodes');
              }}
              onDragEnd={() => {
                setDraggedItemType(null);
                setIsHoveringBeaker(false);
              }}
              className={`flex flex-col items-center justify-center transition-all duration-200 cursor-grab active:cursor-grabbing relative group shrink-0 ${
                electrodesPlaced 
                  ? 'opacity-30 pointer-events-none' 
                  : 'hover:scale-105'
              }`}
            >
              <div className={`w-14 h-14 flex items-center justify-center rounded-2xl transition-all duration-200 bg-black/20 group-hover:bg-amber-500/40 shadow-inner group-hover:shadow-[0_0_15px_rgba(245,158,11,0.5)] border border-white/5`}>
                <svg width="20" height="34" viewBox="0 0 24 40" className="pointer-events-none scale-90">
                  <rect x="0" y="0" width="8" height="36" fill="#94a3b8" rx="2" stroke="#475569" strokeWidth="1" />
                  <circle cx="4" cy="3" r="1.5" fill="#1e293b" />
                  <text x="4" y="26" fill="#1e293b" fontSize="10" fontWeight="bold" textAnchor="middle">-</text>
                  <rect x="16" y="0" width="8" height="36" fill="#fb923c" rx="2" stroke="#c2410c" strokeWidth="1" />
                  <circle cx="20" cy="3" r="1.5" fill="#1e293b" />
                  <text x="20" y="26" fill="#1e293b" fontSize="10" fontWeight="bold" textAnchor="middle">+</text>
                </svg>
                {electrodesPlaced && <CheckCircle2 className="w-4 h-4 text-emerald-400 absolute top-0 right-3 bg-[#1e1b4b] rounded-full" />}
              </div>
              <span className="text-[10px] text-white/80 font-medium text-center mt-1.5 leading-tight tracking-wide px-1">
                electrodes
              </span>
            </div>

            <div 
              draggable={electrodesPlaced && !outputDevice}
              onDragStart={(e) => {
                e.dataTransfer.setData('type', 'device');
                e.dataTransfer.setData('deviceId', 'bulb');
                setDraggedItemType('device');
              }}
              onDragEnd={() => {
                setDraggedItemType(null);
                setIsHoveringCircuit(false);
              }}
              className={`flex flex-col items-center justify-center transition-all duration-200 cursor-grab active:cursor-grabbing relative group shrink-0 ${
                outputDevice === 'bulb'
                  ? 'opacity-80 pointer-events-none' 
                  : outputDevice || !electrodesPlaced 
                    ? 'opacity-30 pointer-events-none'
                    : 'hover:scale-105'
              }`}
            >
              <div className={`w-14 h-14 flex items-center justify-center rounded-2xl transition-all duration-200 ${outputDevice === 'bulb' ? 'bg-yellow-500/40 border-yellow-400/50' : 'bg-black/20 group-hover:bg-yellow-500/40 shadow-inner group-hover:shadow-[0_0_15px_rgba(234,179,8,0.5)] border border-white/5'}`}>
                <Lightbulb className="w-7 h-7 text-white/90" />
                {outputDevice === 'bulb' && <CheckCircle2 className="w-4 h-4 text-emerald-400 absolute top-0 right-3 bg-[#1e1b4b] rounded-full" />}
              </div>
              <span className="text-[10px] text-white/80 font-medium text-center mt-1.5 leading-tight tracking-wide px-1">
                light bulb
              </span>
            </div>

            <div 
              draggable={electrodesPlaced && !outputDevice}
              onDragStart={(e) => {
                e.dataTransfer.setData('type', 'device');
                e.dataTransfer.setData('deviceId', 'fan');
                setDraggedItemType('device');
              }}
              onDragEnd={() => {
                setDraggedItemType(null);
                setIsHoveringCircuit(false);
              }}
              className={`flex flex-col items-center justify-center transition-all duration-200 cursor-grab active:cursor-grabbing relative group shrink-0 ${
                outputDevice === 'fan'
                  ? 'opacity-80 pointer-events-none' 
                  : outputDevice || !electrodesPlaced 
                    ? 'opacity-30 pointer-events-none'
                    : 'hover:scale-105'
              }`}
            >
              <div className={`w-14 h-14 flex items-center justify-center rounded-2xl transition-all duration-200 ${outputDevice === 'fan' ? 'bg-cyan-500/40 border-cyan-400/50' : 'bg-black/20 group-hover:bg-cyan-500/40 shadow-inner group-hover:shadow-[0_0_15px_rgba(6,182,212,0.5)] border border-white/5'}`}>
                <Fan className="w-7 h-7 text-white/90" />
                {outputDevice === 'fan' && <CheckCircle2 className="w-4 h-4 text-emerald-400 absolute top-0 right-3 bg-[#1e1b4b] rounded-full" />}
              </div>
              <span className="text-[10px] text-white/80 font-medium text-center mt-1.5 leading-tight tracking-wide px-1">
                electric fan
              </span>
            </div>

            <div 
              draggable={electrodesPlaced && outputDevice && !wiresConnected}
              onDragStart={(e) => {
                e.dataTransfer.setData('type', 'wires');
                setDraggedItemType('wires');
              }}
              onDragEnd={() => {
                setDraggedItemType(null);
                setIsHoveringCircuit(false);
              }}
              className={`flex flex-col items-center justify-center transition-all duration-200 cursor-grab active:cursor-grabbing relative group shrink-0 ${
                wiresConnected || !electrodesPlaced || !outputDevice
                  ? 'opacity-30 pointer-events-none' 
                  : 'hover:scale-105'
              }`}
            >
              <div className={`w-14 h-14 flex items-center justify-center rounded-2xl transition-all duration-200 bg-black/20 group-hover:bg-rose-500/40 shadow-inner group-hover:shadow-[0_0_15px_rgba(244,63,94,0.5)] border border-white/5`}>
                <svg width="28" height="24" viewBox="0 0 40 30" className="pointer-events-none">
                  <path d="M 4 26 C 4 8, 16 2, 20 16 S 36 8, 36 26" fill="none" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
                  <path d="M 1 25 L 7 25 L 6 30 L 2 30 Z" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1"/>
                  <path d="M 33 25 L 39 25 L 38 30 L 34 30 Z" fill="#1e293b" stroke="#000000" strokeWidth="1"/>
                </svg>
                {wiresConnected && <CheckCircle2 className="w-4 h-4 text-emerald-400 absolute top-0 right-3 bg-[#1e1b4b] rounded-full" />}
              </div>
              <span className="text-[10px] text-white/80 font-medium text-center mt-1.5 leading-tight tracking-wide px-1">
                wires
              </span>
            </div>

            <div className="w-8 h-[2px] bg-white/10 rounded-full my-4 hidden md:block" />

            {/* Switch */}
            <div className="flex flex-col items-center group relative mt-auto md:mt-2 shrink-0">
              <button 
                onClick={() => setSwitchClosed(!switchClosed)}
                disabled={!wiresConnected}
                className={`w-14 h-14 flex items-center justify-center rounded-2xl transition-all duration-200 shadow-inner border border-white/5 ${
                  !wiresConnected 
                    ? 'bg-black/20 opacity-30 cursor-not-allowed' 
                    : switchClosed 
                      ? 'bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.5)]' 
                      : 'bg-black/20 hover:bg-emerald-500/50 text-white/70 hover:text-white'
                }`}
              >
                <Power className="w-7 h-7" />
              </button>
              <span className="text-[10px] text-white/80 font-medium text-center mt-1.5 leading-tight tracking-wide px-1 md:block">
                {switchClosed ? 'power on' : 'power'}
              </span>
            </div>
          </div>
        </section>

        {/* CENTER: Canvas / Lab Workbench */}
        <section className="flex-1 bg-[#0A0D14] rounded-2xl border border-indigo-500/20 shadow-[0_0_30px_rgba(0,0,0,0.5)] relative overflow-hidden flex items-center justify-center border-b-[6px] border-b-slate-900 min-h-0">
          <div className="absolute inset-0 bg-[radial-gradient(rgba(99,102,241,0.15)_1px,transparent_1px)] [background-size:24px_24px] opacity-60"></div>
          
          <div className="relative w-full h-full flex items-center justify-center p-2 lg:p-4 z-10 text-center flex-shrink-0">

            {/* This wrapper guarantees an exact 4:5 aspect ratio without vertical stretching */}
            <div 
              className="relative w-full max-w-[450px] mx-auto" 
              style={{ aspectRatio: '4/5', maxHeight: '100%' }}
            >
              
              {/* Drop Zones (Absolute HTML Overlays mapping exactly over SVG coordinates) */}
              {/* 1. Beaker Drop Zone (For Solutions & Electrodes) */}
              <div 
                className={`absolute bottom-[8%] left-[25%] w-[50%] h-[55%] rounded-3xl z-40 transition-all ${
                  (draggedItemType === 'solution' || draggedItemType === 'electrodes') 
                    ? isHoveringBeaker 
                      ? 'bg-blue-400/30 border-4 border-dashed border-blue-500 scale-105 shadow-[0_0_20px_rgba(59,130,246,0.3)]' 
                      : 'border-2 border-transparent'
                    : 'pointer-events-none border-transparent'
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggedItemType === 'solution' || draggedItemType === 'electrodes') setIsHoveringBeaker(true);
                }}
                onDragLeave={() => setIsHoveringBeaker(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsHoveringBeaker(false);
                  const type = e.dataTransfer.getData('type');
                  if (type === 'solution') {
                    handlePourSolution(e.dataTransfer.getData('solutionId') as SolutionType);
                  } else if (type === 'electrodes') {
                    setElectrodesPlaced(true);
                  }
                }}
              />

              {/* Universal Canvas Drop Zone for Device */}
              {!outputDevice && (
                <div 
                  className={`absolute inset-0 z-30 transition-all ${
                    draggedItemType === 'device'
                      ? 'border-4 border-dashed border-cyan-400/50 bg-cyan-400/5'
                      : 'pointer-events-none'
                  }`}
                  onDragOver={(e) => { e.preventDefault(); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.getData('type') === 'device') {
                      setOutputDevice(e.dataTransfer.getData('deviceId') as 'bulb' | 'fan');
                      const svgEl = svgRef.current;
                      if (svgEl) {
                        const rect = svgEl.getBoundingClientRect();
                        const xRatio = 400 / rect.width;
                        const yRatio = 500 / rect.height;
                        const x = (e.clientX - rect.left) * xRatio;
                        const y = (e.clientY - rect.top) * yRatio;
                        setDevicePos({ x, y });
                      }
                    }
                  }}
                />
              )}

              {/* Dynamic Wires Drop Zone (Follows Device) */}
              {electrodesPlaced && outputDevice && !wiresConnected && (
                <div 
                  className={`absolute z-40 transition-all rounded-full ${
                    draggedItemType === 'wires'
                      ? 'bg-rose-500/30 border-4 border-dashed border-rose-400 scale-[2] shadow-[0_0_20px_rgba(244,63,94,0.5)] animate-pulse'
                      : 'pointer-events-none border-transparent'
                  }`}
                  style={{
                    left: `${(devicePos.x / 400) * 100}%`,
                    top: `${(devicePos.y / 500) * 100}%`,
                    width: '60px',
                    height: '60px',
                    transform: 'translate(-50%, -50%)'
                  }}
                  onDragOver={(e) => { e.preventDefault(); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.getData('type') === 'wires') setWiresConnected(true);
                  }}
                />
              )}

              {/* Base Layer: Beaker Back & Liquid Region */}
              <svg ref={svgRef} className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid meet">
              <ellipse cx="200" cy="180" rx="100" ry="8" fill="rgba(30,41,59,0.5)" stroke="#6366f1" strokeWidth="2" />
              
              {/* Dynamic Liquid */}
              {fillLevel > 0 && solution && (
                <g style={{ transition: 'all 0.1s linear' }}>
                  <path d={`M 102 440 L 102 ${liquidTopY} A 98 8 0 0 1 298 ${liquidTopY} L 298 440 A 18 18 0 0 1 280 458 L 120 458 A 18 18 0 0 1 102 440 Z`} fill={solution.color} />
                  <ellipse cx="200" cy={liquidTopY} rx="98" ry="8" fill={solution.darkColor} />
                </g>
              )}
            </svg>

            {/* Canvas Layer: Ions/Molecules (Clipped by Liquid bounds roughly or drawn strictly within bounds) */}
            <canvas 
              ref={canvasRef} 
              width={400} 
              height={500} 
              className="absolute inset-0 w-full h-full z-10 pointer-events-none"
            />

            {/* Foreground Layer: Hardware Assembly */}
            <svg className="absolute inset-0 w-full h-full z-20" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid meet">
              
              {/* Electrodes (Sliding down animation) */}
              <g style={{ 
                transform: `translateY(${electrodesPlaced ? '0px' : '-100px'})`, 
                opacity: electrodesPlaced ? 1 : 0,
                transition: 'all 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)' 
              }}>
                {/* Left Cathode */}
                <rect x="130" y="160" width="20" height="260" fill="#94a3b8" rx="2" stroke="#475569" strokeWidth="2" />
                <text x="140" y="400" fill="#1e293b" fontSize="22" fontWeight="bold" textAnchor="middle">-</text>
                <circle cx="140" cy="150" r="6" fill="#334155" /> {/* Wire terminal plug */}
                
                {/* Right Anode */}
                <rect x="250" y="160" width="20" height="260" fill="#fb923c" rx="2" stroke="#c2410c" strokeWidth="2" />
                <text x="260" y="400" fill="#1e293b" fontSize="22" fontWeight="bold" textAnchor="middle">+</text>
                <circle cx="260" cy="150" r="6" fill="#334155" /> {/* Wire terminal plug */}
              </g>

              {/* Dynamic Connecting Wires */}
              {wiresConnected && electrodesPlaced && outputDevice && (
                <g style={{ transition: 'all 0.5s ease', opacity: wiresConnected ? 1 : 0 }}>
                  {/* Left Wire from (battery (-) -> left electrode) */}
                  <path d="M 170 80 L 140 80 L 140 150" fill="none" stroke="#475569" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
                  
                  {/* Wire from battery (+) -> devicePos left terminal (-20, 0) relative to device? 
                      Actually we connect battery to Switch, Switch to Right Electrode, Right Electrode to Device? 
                      Let's refine wiring: Battery (+) -> Switch -> Right Electrode. Left Electrode -> Device. Device -> Battery (-)
                      For visuals: 
                      1) Left electrode (140, 150) -> Battery (-) (170, 80)
                      2) Battery (+) (230, 80) -> Switch (280, 80)
                      3) Switch (280, 110) -> Right electrode (260, 150)
                      4) Right electrode (260, 150) -> Device Right terminal
                      5) Device Left terminal -> Left electrode (140, 150)?
                      This feels complex. Let's make it simpler and visually pleasing:
                      Battery (-) is at (170,80). Left Electrode is at (140, 150).
                      Battery (+) is at (230,80). Right Electrode is at (260, 150).
                      
                      Wire 1: Left electrode (140,150) to Device (devicePos.x, devicePos.y)
                      Wire 2: Right electrode (260,150) to Device (devicePos.x, devicePos.y)
                      Let's draw dynamic curves:
                   */}

                  {/* Battery (-) -> Left Electrode */}
                  <path d="M 170 80 L 140 80 L 140 150" fill="none" stroke="#334155" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
                  
                  {/* Battery (+) -> Switch -> Right Electrode */}
                  <path d="M 230 80 L 260 80 L 260 115 M 260 148 L 260 150" fill="none" stroke="#334155" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />

                  {/* Switch Interactive Visual at (260, 115) to (260, 148) */}
                  <g transform="translate(260, 115)">
                    <circle cx="0" cy="0" r="5" fill="#f8fafc" />
                    <circle cx="0" cy="33" r="5" fill="#f8fafc" />
                    <line x1="0" y1="0" x2="0" y2="33" stroke="#f43f5e" strokeWidth="6" strokeLinecap="round" 
                          style={{ transformOrigin: '0px 0px', transform: `rotate(${switchClosed ? '0deg' : '-35deg'})`, transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)' }} />
                  </g>

                  {/* Dynamic Flexible Wires to Device */}
                  <path 
                    d={`M 140 150 C 140 ${devicePos.y - 100}, ${devicePos.x - 10} ${devicePos.y - 50}, ${devicePos.x - 8} ${devicePos.y}`} 
                    fill="none" stroke="#475569" strokeWidth="4" strokeLinecap="round" 
                  />
                  <path 
                    d={`M 260 150 C 260 ${devicePos.y - 100}, ${devicePos.x + 10} ${devicePos.y - 50}, ${devicePos.x + 8} ${devicePos.y}`} 
                    fill="none" stroke="#ea580c" strokeWidth="4" strokeLinecap="round" 
                  />
                </g>
              )}

              {/* Central Power Source (Battery) */}
              <g transform="translate(160, 45)" style={{ opacity: electrodesPlaced ? 1 : 0, transition: 'opacity 0.5s' }}>
                <rect x="0" y="10" width="80" height="36" fill="#1e293b" rx="6" stroke="#334155" strokeWidth="2" />
                <rect x="10" y="0" width="10" height="15" fill="#64748b" /> {/* (-) Terminal left */}
                <rect x="60" y="0" width="10" height="15" fill="#f43f5e" rx="1"/> {/* (+) Terminal right */}
                <text x="40" y="34" fill="#f8fafc" fontSize="16" fontWeight="bold" textAnchor="middle">9v</text>
              </g>

              {/* The Output Device (Bulb or Fan) - Draggable */}
              {outputDevice && (
                <g 
                  transform={`translate(${devicePos.x}, ${devicePos.y})`}
                  style={{ cursor: isDraggingDevice ? 'grabbing' : 'grab', pointerEvents: 'auto' }}
                  onPointerDown={handlePointerDownDevice}
                  onPointerMove={handlePointerMoveDevice}
                  onPointerUp={handlePointerUpDevice}
                  onPointerCancel={handlePointerUpDevice}
                >
                  {/* Invisible hit box for easier dragging */}
                  <circle cx="0" cy="-5" r="35" fill="transparent" />
                  
                  {outputDevice === 'bulb' && (
                    <>
                      {/* Bulb Glow */}
                      {isCircuitActive && bulbValue > 0 && (
                        <>
                          <circle cx="0" cy="-15" r={20 + bulbValue * 30} fill={`rgba(253, 224, 71, ${bulbValue * 0.3})`} filter="blur(8px)" />
                          <circle cx="0" cy="-15" r={10 + bulbValue * 20} fill={`rgba(253, 224, 71, ${bulbValue * 0.6})`} filter="blur(4px)" />
                        </>
                      )}
                      {/* Base */}
                      <path d="M -8 5 L 8 5 L 5 18 L -5 18 Z" fill="#334155" />
                      <rect x="-6" y="6" width="12" height="2" fill="#1e293b" />
                      <rect x="-5" y="10" width="10" height="2" fill="#1e293b" />
                      {/* Glass */}
                      <circle cx="0" cy="-15" r="22" fill={isCircuitActive && bulbValue > 0 ? `rgba(254, 240, 138, ${bulbValue * 0.9 + 0.1})` : 'rgba(255, 255, 255, 0.1)'} stroke="#94a3b8" strokeWidth="2" />
                      {/* Filament */}
                      <path d="M -6 5 L -6 -5 L 0 -15 L 6 -5 L 6 5" fill="none" stroke={isCircuitActive && bulbValue > 0 ? '#fff' : '#64748b'} strokeWidth="1.5" />
                    </>
                  )}
                  {outputDevice === 'fan' && (
                    <>
                      {/* Fan Base */}
                      <path d="M -8 5 L 8 5 L 5 18 L -5 18 Z" fill="#334155" />
                      {/* Fan Housing */}
                      <circle cx="0" cy="-15" r="22" fill="#0f172a" stroke="#475569" strokeWidth="3" />
                      <circle cx="0" cy="-15" r="5" fill="#f8fafc" />
                      {/* Fan Blades */}
                      <g style={{ 
                        transformOrigin: '0px -15px', 
                        animation: isCircuitActive && bulbValue > 0 ? `spin ${1.5 / bulbValue}s linear infinite` : 'none' 
                      }}>
                        <path d="M 0 -15 Q 15 -10 10 0 L 0 -15" fill="#22d3ee" stroke="#06b6d4" strokeWidth="1" />
                        <path d="M 0 -15 Q -15 -10 -10 -30 L 0 -15" fill="#22d3ee" stroke="#06b6d4" strokeWidth="1" />
                        <path d="M 0 -15 Q 10 -30 0 -25 L 0 -15" fill="#22d3ee" stroke="#06b6d4" strokeWidth="1" />
                        {/* 4 blades */}
                        <path d="M 0 -15 L -8 -30 A 15 15 0 0 1 8 -30 Z" fill="#06b6d4" transform="rotate(0, 0, -15)" />
                        <path d="M 0 -15 L -8 -30 A 15 15 0 0 1 8 -30 Z" fill="#06b6d4" transform="rotate(90, 0, -15)" />
                        <path d="M 0 -15 L -8 -30 A 15 15 0 0 1 8 -30 Z" fill="#06b6d4" transform="rotate(180, 0, -15)" />
                        <path d="M 0 -15 L -8 -30 A 15 15 0 0 1 8 -30 Z" fill="#06b6d4" transform="rotate(270, 0, -15)" />
                      </g>
                    </>
                  )}
                </g>
              )}

              {/* Front Glass Outline */}
              <path d="M 100 180 L 100 440 A 20 20 0 0 0 120 460 L 280 460 A 20 20 0 0 0 300 440 L 300 180" fill="none" stroke="#6366f1" strokeWidth="4" />
              <path d="M 102 180 L 102 440 A 18 18 0 0 0 120 458 L 280 458 A 18 18 0 0 0 298 440 L 298 180" fill="rgba(255,255,255,0.05)" pointerEvents="none" />
              <path d="M 100 180 C 100 190 300 190 300 180" fill="none" stroke="#6366f1" strokeWidth="2" />
              
              {/* Pouring Animation Overlay */}
              {isPouring && solution && (
                <g className="animate-in fade-in zoom-in slide-in-from-right-10 duration-300 pointer-events-none">
                  {/* Liquid Stream (down into Beaker) */}
                  {fillLevel > 0.05 && (
                    <rect x="194" y="140" width="12" height={Math.max(0, liquidTopY - 140)} fill={solution.color} className="animate-pulse" />
                  )}
                  {/* Tilted Flask Bottle */}
                  <g transform="translate(210, 130) rotate(-65)">
                     {/* Liquid inside flask */}
                     <path d="M -10 30 L 35 110 A 15 15 0 0 1 20 130 L -20 130 A 15 15 0 0 1 -35 110 Z" fill={solution.darkColor} />
                     {/* Spout at (0,0) */}
                     <path d="M -10 -15 L 10 -15 L 10 30 L 35 110 A 15 15 0 0 1 20 130 L -20 130 A 15 15 0 0 1 -35 110 L -10 30 Z" fill="rgba(255,255,255,0.2)" stroke="#818cf8" strokeWidth="4" strokeLinejoin="round" />
                  </g>
                </g>
              )}
            </svg>
            </div>
          </div>
        </section>

        {/* RIGHT: Live Data & Explanations */}
        <section className="flex-none w-full md:w-[200px] lg:w-[280px] flex flex-row md:flex-col gap-3 lg:gap-4 h-[180px] md:h-full overflow-x-auto md:overflow-y-auto overflow-y-hidden md:overflow-x-hidden modern-scrollbar-dark shrink-0">
          
          <div className="flex-none w-[200px] md:w-full bg-[#1e1b4b] p-3 lg:p-4 rounded-xl border border-indigo-500/30 shadow-[0_0_20px_rgba(0,0,0,0.3)] flex flex-col justify-center relative overflow-hidden shrink-0">
            <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500 shadow-[0_0_10px_#6366f1]"></div>
            <h2 className="font-bold cursor-default text-indigo-300 flex items-center gap-2 mb-3 lg:mb-4 text-xs lg:text-sm lowercase tracking-wider">
              system state
            </h2>
            
            <div className="space-y-2 lg:space-y-3 cursor-default">
              <ChecklistItem active={!!solution} text="solution in beaker" />
              <ChecklistItem active={electrodesPlaced} text="electrodes submerged" />
              <ChecklistItem active={!!outputDevice} text="output device placed" />
              <ChecklistItem active={wiresConnected} text="circuit wired" />
              <ChecklistItem active={switchClosed} text="switch closed" />
            </div>
          </div>

          <div className="flex-none w-auto md:w-full flex-col bg-[#0f172a] p-3 lg:p-5 rounded-xl border border-indigo-500/20 shadow-[0_0_20px_rgba(0,0,0,0.5)] shrink-0 flex overflow-y-auto modern-scrollbar-dark min-w-[240px]">
            <h2 className="font-bold text-indigo-400 flex items-center gap-2 mb-3 lg:mb-4 text-xs lg:text-sm lowercase tracking-wider">
              sensor output
            </h2>
            
            <div className="grid gap-2 lg:gap-3">
              <div className="flex justify-between items-center bg-[#0b0f19] p-2 lg:p-2.5 rounded-lg border border-indigo-500/10">
                <span className="text-xs lg:text-sm font-medium text-indigo-300/80 lowercase">status</span>
                <Badge variant={bulbStatus === 'BRIGHT' ? 'success' : bulbStatus === 'DIM' ? 'warning' : 'neutral'}>
                  {outputDevice === 'fan' ? (
                    <Fan className={`w-3 h-3 lg:w-3.5 lg:h-3.5 mr-1 lg:mr-1.5 inline ${bulbStatus !== 'OFF' ? 'animate-spin' : ''}`} />
                  ) : (
                    <Lightbulb className={`w-3 h-3 lg:w-3.5 lg:h-3.5 mr-1 lg:mr-1.5 inline ${bulbStatus !== 'OFF' ? 'fill-current' : ''}`} />
                  )}
                  <span className="lowercase">{bulbStatus === 'OFF' ? 'OFF' : outputDevice === 'fan' ? (bulbStatus === 'BRIGHT' ? 'FAST' : 'SLOW') : bulbStatus}</span>
                </Badge>
              </div>

              <div className="flex flex-col bg-[#0b0f19] p-2 lg:p-3 rounded-lg border border-indigo-500/10 gap-1 lg:gap-1.5">
                <span className="text-xs font-semibold text-indigo-300/80 lowercase tracking-wide flex justify-between">
                  <span>conductivity</span>
                  <span className={`${isCircuitActive && solution && solution.type === 'strong_electrolyte' ? 'text-emerald-400' : isCircuitActive && solution && solution.type === 'weak_electrolyte' ? 'text-cyan-400' : 'text-indigo-500/50'}`}>
                    {solution ? (isCircuitActive ? (solution.conductivity || 0).toFixed(1) : '0.0') : '0.0'} mS/cm
                  </span>
                </span>
                <span className={`text-[10px] lg:text-xs font-bold tracking-wide lowercase ${isCircuitActive && solution && solution.type === 'strong_electrolyte' ? 'text-emerald-400' : isCircuitActive && solution && solution.type === 'weak_electrolyte' ? 'text-cyan-400' : 'text-indigo-500/50'}`}>
                  {!isCircuitActive ? 'off' : solution?.type === 'strong_electrolyte' ? 'high (100%)' : solution?.type === 'weak_electrolyte' ? 'low (<5%)' : 'none (0%)'}
                </span>
              </div>
            </div>

            {solution && isCircuitActive && (
               <div className="pt-3 lg:pt-4 mt-auto">
                <button 
                  onClick={() => setShowExplanation(!showExplanation)}
                  className="w-full flex items-center justify-center gap-1.5 lg:gap-2 font-semibold py-2 lg:py-2.5 rounded-lg transition-colors text-xs lg:text-sm border bg-indigo-500/10 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/20 lowercase"
                >
                  <Info className="w-3.5 h-3.5 lg:w-4 lg:h-4" /> lab conclusion
                </button>
               </div>
            )}
            
            {showExplanation && solution && (
              <div className="mt-3 lg:mt-4 p-3 lg:p-4 bg-[#0A0D14] border border-indigo-500/30 rounded-xl rounded-tl-none relative animate-in fade-in slide-in-from-top-2 shadow-inner">
                <h4 className="text-cyan-400 font-semibold mb-1 lg:mb-2 text-[10px] lg:text-xs lowercase tracking-wide flex items-center gap-1">
                  scientific observation
                </h4>
                <p className="text-indigo-200/80 text-xs lg:text-sm leading-relaxed lowercase">
                  {solution.explanation}
                </p>
              </div>
            )}
          </div>
        </section>

      </main>
    </div>
  );
}

// === Subcomponents ===

function ChecklistItem({ active, text }: { active: boolean, text: string }) {
  return (
    <div className={`flex items-center gap-2 lg:gap-3 transition-opacity ${active ? 'opacity-100' : 'opacity-40'} cursor-default`}>
      <div className={`flex justify-center items-center rounded-full w-5 h-5 lg:w-6 lg:h-6 border flex-shrink-0 ${active ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-indigo-500/20 bg-indigo-500/5'}`}>
        {active ? <CheckCircle2 className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-emerald-400" /> : <Circle className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-indigo-500/30" />}
      </div>
      <span className={`text-xs lg:text-sm font-medium lowercase ${active ? 'text-indigo-200' : 'text-indigo-300/40'}`}>{text}</span>
    </div>
  );
}

function Badge({ children, variant }: { children: React.ReactNode, variant: 'success' | 'warning' | 'neutral' }) {
  const styles = {
    success: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.3)]',
    warning: 'bg-amber-500/20 text-amber-300 border-amber-500/30 shadow-[0_0_8px_rgba(245,158,11,0.2)]',
    neutral: 'bg-[#131b2f] text-indigo-500/70 border-indigo-500/20'
  };
  return (
    <span className={`px-2 py-0.5 lg:px-2.5 lg:py-1 rounded text-[10px] lg:text-xs font-bold border tracking-wider lowercase ${styles[variant]} flex items-center transition-all cursor-default`}>
      {children}
    </span>
  );
}
