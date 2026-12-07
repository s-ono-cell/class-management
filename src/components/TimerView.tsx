import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface TimerViewProps {
  isActive: boolean;
}

type AnimState = 'idle' | 'punching' | 'shattered';
type TimerStatus = 'ready' | 'running' | 'paused' | 'done';

interface RockParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
}

const PRESETS: { label: string; seconds: number }[] = [
  { label: '30秒', seconds: 30 },
  { label: '1分', seconds: 60 },
  { label: '3分', seconds: 180 },
  { label: '5分', seconds: 300 },
  { label: '10分', seconds: 600 },
];

const PARTICLE_COLORS = ['#64748b', '#475569', '#334155', '#94a3b8', '#cbd5e1'];

export const TimerView = React.memo(function TimerView({ isActive }: TimerViewProps) {
  const [totalSeconds, setTotalSeconds] = useState(20);
  const [remainingSeconds, setRemainingSeconds] = useState(20);
  const [isRunning, setIsRunning] = useState(false);
  const [timerStatus, setTimerStatus] = useState<TimerStatus>('ready');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [overlayText, setOverlayText] = useState('タイマー終了時に渾身の昇竜拳を発動！');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const animRef = useRef<{
    state: AnimState;
    punchProgress: number;
    secPunchProgress: number;
    particles: RockParticle[];
    kiAuraFrame: number;
  }>({
    state: 'idle',
    punchProgress: 0,
    secPunchProgress: 0,
    particles: [],
    kiAuraFrame: 0,
  });

  const initAudio = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtxRef.current = new AudioCtx();
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
  }, []);

  const playShatterSound = useCallback(() => {
    if (!soundEnabledRef.current) return;
    initAudio();
    const audioCtx = audioCtxRef.current;
    if (!audioCtx) return;

    try {
      const now = audioCtx.currentTime;

      const osc = audioCtx.createOscillator();
      const oscGain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.6);
      oscGain.gain.setValueAtTime(0.7, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(oscGain);
      oscGain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.6);

      const bufferSize = audioCtx.sampleRate * 1.0;
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.Q.setValueAtTime(0.9, now);

      const noiseGain = audioCtx.createGain();
      noiseGain.gain.setValueAtTime(0.65, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(audioCtx.destination);
      noise.start(now);
      noise.stop(now + 1.0);

      const alarmStartTime = now + 0.7;
      const beepDuration = 0.12;
      const gapWithinGroup = 0.1;
      const gapBetweenGroups = 0.4;

      const playBeep = (startTime: number) => {
        const beepOsc = audioCtx.createOscillator();
        const beepGain = audioCtx.createGain();
        beepOsc.type = 'square';
        beepOsc.frequency.setValueAtTime(2093, startTime);
        beepGain.gain.setValueAtTime(0.35, startTime);
        beepGain.gain.exponentialRampToValueAtTime(0.01, startTime + beepDuration);
        beepOsc.connect(beepGain);
        beepGain.connect(audioCtx.destination);
        beepOsc.start(startTime);
        beepOsc.stop(startTime + beepDuration);
      };

      for (let group = 0; group < 3; group++) {
        const groupOffset =
          alarmStartTime +
          group * (3 * beepDuration + 2 * gapWithinGroup + gapBetweenGroups);
        for (let i = 0; i < 3; i++) {
          playBeep(groupOffset + i * (beepDuration + gapWithinGroup));
        }
      }
    } catch {
      // Audio playback blocked or unavailable
    }
  }, [initAudio]);

  const resetAnimationState = useCallback(() => {
    animRef.current.state = 'idle';
    animRef.current.punchProgress = 0;
    animRef.current.secPunchProgress = 0;
    animRef.current.particles = [];
    setOverlayText('タイマー終了時に渾身の昇竜拳を発動！');
  }, []);

  const triggerSecPunch = useCallback(() => {
    animRef.current.secPunchProgress = 1.0;
  }, []);

  const triggerPunchAnimation = useCallback(() => {
    const canvas = canvasRef.current;
    const width = canvas?.width || 420;
    const height = canvas?.height || 200;
    const targetX = Math.max(width * 0.5 + 35, 180);

    animRef.current.state = 'punching';
    animRef.current.punchProgress = 0;
    setOverlayText('昇竜拳で岩を粉砕！');
    playShatterSound();

    const particles: RockParticle[] = [];
    for (let i = 0; i < 35; i++) {
      particles.push({
        x: targetX + (Math.random() - 0.5) * 20,
        y: height * 0.55,
        vx: (Math.random() - 0.2) * 12 + 2,
        vy: -(Math.random() * 14 + 6),
        size: Math.random() * 11 + 5,
        color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.35,
      });
    }
    animRef.current.particles = particles;
  }, [playShatterSound]);

  // Countdown interval
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setIsRunning(false);
          setTimerStatus('done');
          triggerPunchAnimation();
          return 0;
        }
        triggerSecPunch();
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, triggerPunchAnimation, triggerSecPunch]);

  // Canvas resize observer + 60fps animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const resizeCanvas = () => {
      const w = container.clientWidth;
      const h = container.clientHeight || 208;
      if (w > 0 && h > 0) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(container);

    let rafId = 0;

    const drawTarget = (
      ctx: CanvasRenderingContext2D,
      x: number,
      groundY: number,
      hitProgress: number
    ) => {
      ctx.save();
      ctx.translate(x, groundY);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-25, -15, 50, 15);

      const shake = hitProgress > 0 ? (Math.random() - 0.5) * 8 : 0;
      ctx.translate(shake, 0);

      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-20, -15);
      ctx.lineTo(-28, -50);
      ctx.lineTo(0, -85);
      ctx.lineTo(25, -55);
      ctx.lineTo(22, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (hitProgress > 0.1) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -85);
        ctx.lineTo(-5, -50);
        ctx.lineTo(5, -20);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawKarateka = (
      ctx: CanvasRenderingContext2D,
      x: number,
      groundY: number,
      state: AnimState,
      progress: number,
      secPunchProgress: number,
      kiAuraFrame: number
    ) => {
      ctx.save();
      let jumpY = 0;
      let isLeaping = false;

      if (state === 'punching') {
        if (progress < 0.22) {
          jumpY = (progress / 0.22) * 10;
        } else if (progress >= 0.22 && progress <= 0.85) {
          isLeaping = true;
          const jumpPhase = (progress - 0.22) / 0.63;
          jumpY = -Math.sin(jumpPhase * Math.PI) * 75;
        }
      }

      ctx.translate(x, groundY + jumpY);

      const headY = -95;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, headY, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-15, headY - 8, 30, 6);
      ctx.beginPath();
      ctx.moveTo(-14, headY - 5);
      const tailFlap = isLeaping ? 8 : Math.sin(kiAuraFrame * 5) * 4;
      ctx.lineTo(-26 - tailFlap, headY + (isLeaping ? 12 : -2));
      ctx.lineTo(-24, headY + (isLeaping ? 18 : 5));
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, headY - 3, 5, 2);

      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, headY + 12);
      ctx.lineTo(18, headY + 12);
      ctx.lineTo(15, -30);
      ctx.lineTo(-15, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-16, -34, 32, 7);
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(-6, -10);
      ctx.lineTo(2, -10);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      if (isLeaping) {
        ctx.beginPath();
        ctx.moveTo(-12, -30);
        ctx.lineTo(-22, -8);
        ctx.lineTo(-14, -6);
        ctx.lineTo(-6, -30);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(6, -30);
        ctx.lineTo(18, 5);
        ctx.lineTo(26, 3);
        ctx.lineTo(14, -30);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-12, -30);
        ctx.lineTo(-28, 0);
        ctx.lineTo(-18, 0);
        ctx.lineTo(-6, -30);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(6, -30);
        ctx.lineTo(24, 0);
        ctx.lineTo(32, 0);
        ctx.lineTo(14, -30);
        ctx.fill();
      }

      if (state === 'punching') {
        if (progress < 0.22) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-18, headY + 28, 12, 14);
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(-14, headY + 44, 7, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(8, headY + 18);
          ctx.lineTo(14, headY + 36);
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(14, headY + 38, 6, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, -10, 24 + Math.sin(kiAuraFrame * 10) * 4, 0, Math.PI * 2);
          ctx.stroke();
        } else if (isLeaping) {
          const fistX = 14;
          const fistY = headY - 42;

          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-14, headY + 18, 12, 10);
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(-14, headY + 24, 6, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 11;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(6, headY + 15);
          ctx.lineTo(fistX, fistY);
          ctx.stroke();

          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(fistX, fistY, 8, 0, Math.PI * 2);
          ctx.fill();

          const auraGrad = ctx.createLinearGradient(fistX, fistY - 10, fistX - 20, fistY + 70);
          auraGrad.addColorStop(0, 'rgba(249, 115, 22, 0.9)');
          auraGrad.addColorStop(0.5, 'rgba(234, 179, 8, 0.7)');
          auraGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');

          ctx.fillStyle = auraGrad;
          ctx.beginPath();
          ctx.moveTo(fistX - 10, fistY - 6);
          ctx.quadraticCurveTo(fistX + 22, fistY + 30, fistX + 6, fistY + 65);
          ctx.lineTo(fistX - 16, fistY + 50);
          ctx.quadraticCurveTo(fistX - 6, fistY + 20, fistX - 10, fistY - 6);
          ctx.fill();

          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(fistX, fistY, 14, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(8, headY + 18);
          ctx.lineTo(18, headY + 32);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-8, headY + 18);
          ctx.lineTo(-14, headY + 32);
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(20, headY + 32, 6, 0, Math.PI * 2);
          ctx.arc(-16, headY + 32, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (secPunchProgress > 0) {
        const punchDist = Math.sin(secPunchProgress * Math.PI) * 35;
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-18, headY + 20, 10, 12);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(-20, headY + 26, 6, 0, Math.PI * 2);
        ctx.fill();

        const armStartX = 5;
        const armStartY = headY + 20;
        const armLength = 15 + punchDist;

        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(armStartX, armStartY);
        ctx.lineTo(armStartX + armLength, armStartY);
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(armStartX + armLength + 4, armStartY, 7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(8, headY + 18);
        ctx.lineTo(20, headY + 28);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-8, headY + 18);
        ctx.lineTo(-16, headY + 30);
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(22, headY + 28, 6, 0, Math.PI * 2);
        ctx.arc(-18, headY + 30, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    const drawStage = () => {
      const ctx = canvas.getContext('2d');
      if (ctx && canvas.width > 0 && canvas.height > 0) {
        const anim = animRef.current;
        anim.kiAuraFrame += 0.05;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const groundY = canvas.height * 0.78;
        const targetX = Math.max(canvas.width * 0.5 + 35, 180);
        const karatekaX = targetX - 65;

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, groundY, canvas.width, canvas.height - groundY);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, groundY, canvas.width, 3);

        if (anim.state === 'punching') {
          anim.punchProgress += 0.028;
          if (anim.punchProgress >= 1.0) {
            anim.state = 'shattered';
          }
        }

        if (anim.state !== 'shattered') {
          const hitVal = anim.state === 'punching' && anim.punchProgress > 0.25 ? 1.0 : 0;
          drawTarget(ctx, targetX, groundY, hitVal);
        }

        drawKarateka(
          ctx,
          karatekaX,
          groundY,
          anim.state,
          anim.punchProgress,
          anim.secPunchProgress,
          anim.kiAuraFrame
        );

        if (anim.secPunchProgress > 0) {
          anim.secPunchProgress = Math.max(0, anim.secPunchProgress - 0.1);
        }

        if (anim.state === 'punching' || anim.state === 'shattered') {
          for (const p of anim.particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.55;
            p.rotation += p.vRot;

            if (p.y + p.size > groundY) {
              p.y = groundY - p.size;
              p.vy = -p.vy * 0.28;
              p.vx *= 0.75;
            }

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(drawStage);
    };

    rafId = window.requestAnimationFrame(drawStage);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (isActive && containerRef.current && canvasRef.current) {
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight || 208;
      if (w > 0 && h > 0) {
        canvasRef.current.width = w;
        canvasRef.current.height = h;
      }
    }
  }, [isActive]);

  const adjustTime = (sec: number) => {
    initAudio();
    setRemainingSeconds((prev) => {
      const next = Math.max(0, prev + sec);
      if (!isRunning) {
        setTotalSeconds(next);
      }
      return next;
    });
  };

  const handlePreset = (sec: number) => {
    initAudio();
    setIsRunning(false);
    setTimerStatus('ready');
    setTotalSeconds(sec);
    setRemainingSeconds(sec);
    resetAnimationState();
  };

  const toggleStart = () => {
    initAudio();
    if (!isRunning) {
      if (remainingSeconds <= 0) {
        setRemainingSeconds(totalSeconds > 0 ? totalSeconds : 20);
      }
      resetAnimationState();
      setIsRunning(true);
      setTimerStatus('running');
      triggerSecPunch();
    } else {
      setIsRunning(false);
      setTimerStatus('paused');
    }
  };

  const resetTimer = () => {
    initAudio();
    setIsRunning(false);
    setTimerStatus('ready');
    setRemainingSeconds(totalSeconds);
    resetAnimationState();
  };

  const handleTestPunch = () => {
    initAudio();
    triggerPunchAnimation();
  };

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const statusConfig: Record<TimerStatus, { label: string; badgeClass: string }> = {
    ready: {
      label: '準備中（押忍！）',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    },
    running: {
      label: '修行集中中！',
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    },
    paused: {
      label: '一時中断',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    },
    done: {
      label: '修練完了！',
      badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    },
  };

  const startButtonLabel =
    timerStatus === 'running'
      ? '一時停止'
      : timerStatus === 'paused'
        ? '再開する'
        : timerStatus === 'done'
          ? 'もう一度行う'
          : '修練開始 (スタート)';

  return (
    <section aria-label="正拳突きタイマー" className="max-w-2xl mx-auto space-y-3 select-none">
      {/* ヘッダー */}
      <div className="flex items-center justify-between bg-slate-900 px-4 py-3 rounded-xl border border-slate-800 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="text-xl" aria-hidden="true">
            🥋
          </span>
          <h2 className="text-base font-bold text-amber-400 tracking-tight">
            正拳突きタイマー
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            initAudio();
            setSoundEnabled((prev) => !prev);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors cursor-pointer"
        >
          {soundEnabled ? (
            <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-slate-400" />
          )}
          <span>効果音: {soundEnabled ? 'ON' : 'OFF'}</span>
        </button>
      </div>

      {/* メインタイマーカード */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 shadow-lg flex flex-col items-center">
        <span
          className={`px-3 py-1 rounded-full text-xs font-bold border mb-2 ${statusConfig[timerStatus].badgeClass}`}
        >
          {statusConfig[timerStatus].label}
        </span>

        <div
          className="font-mono tabular-nums text-6xl sm:text-7xl font-black tracking-widest text-cyan-400 my-2"
          style={{
            textShadow:
              '0 0 20px rgba(6, 182, 212, 0.55), 0 0 40px rgba(6, 182, 212, 0.25)',
          }}
        >
          {formattedTime}
        </div>

        <div className="grid grid-cols-4 gap-2 w-full my-3">
          <button
            type="button"
            onClick={() => adjustTime(60)}
            className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs sm:text-sm font-bold border border-slate-700 transition-colors cursor-pointer"
          >
            +1分
          </button>
          <button
            type="button"
            onClick={() => adjustTime(10)}
            className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs sm:text-sm font-bold border border-slate-700 transition-colors cursor-pointer"
          >
            +10秒
          </button>
          <button
            type="button"
            onClick={() => adjustTime(-10)}
            className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs sm:text-sm font-bold border border-slate-700 transition-colors cursor-pointer"
          >
            -10秒
          </button>
          <button
            type="button"
            onClick={() => adjustTime(-60)}
            className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs sm:text-sm font-bold border border-slate-700 transition-colors cursor-pointer"
          >
            -1分
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5 mb-4 text-xs">
          <span className="text-slate-400 font-semibold mr-1">プリセット:</span>
          {PRESETS.map((preset) => (
            <button
              key={preset.seconds}
              type="button"
              onClick={() => handlePreset(preset.seconds)}
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2 w-full">
          <button
            type="button"
            onClick={toggleStart}
            className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold text-sm sm:text-base shadow-md flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{startButtonLabel}</span>
          </button>

          <button
            type="button"
            onClick={resetTimer}
            title="リセット"
            aria-label="リセット"
            className="px-3.5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleTestPunch}
            title="試し割り動作"
            className="inline-flex items-center gap-1 px-3 py-3 rounded-xl bg-amber-600/30 hover:bg-amber-600/50 text-amber-300 font-bold border border-amber-500/40 text-xs transition-colors whitespace-nowrap cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>試し割り</span>
          </button>
        </div>
      </div>

      {/* アニメーションステージ */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-2 overflow-hidden">
        <div ref={containerRef} className="h-52 w-full relative">
          <canvas ref={canvasRef} className="w-full h-full block rounded-xl" />
          <div className="absolute bottom-2 left-0 right-0 text-center text-xs font-semibold text-slate-300 bg-slate-950/70 py-1 backdrop-blur-sm pointer-events-none">
            {overlayText}
          </div>
        </div>
      </div>
    </section>
  );
});
