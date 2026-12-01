import { useEffect, useRef } from "react";
import type { AudioSignal } from "../lib/audio/audio";

export function Waveform({ signal }: { signal: AudioSignal | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const samples = new Float32Array(signal?.analyser.fftSize ?? 0);
    let frame = 0;
    const draw = () => {
      const { clientWidth, clientHeight } = element;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(clientWidth * scale);
      const height = Math.round(clientHeight * scale);
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
      }
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, clientWidth, clientHeight);
      if (!signal) return;
      signal.analyser.getFloatTimeDomainData(samples);
      context.strokeStyle = "#b9f78c";
      context.lineWidth = 1.5;
      context.beginPath();
      for (let i = 0; i < samples.length; i++) {
        const x = (i / (samples.length - 1)) * clientWidth;
        const y = clientHeight * (0.5 - 0.45 * Math.max(-1, Math.min(1, samples[i])));
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [signal]);

  return <canvas ref={canvas} aria-label="Live audio waveform" role="img" />;
}
