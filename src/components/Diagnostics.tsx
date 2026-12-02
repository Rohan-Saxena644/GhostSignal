import { useEffect, useState } from "react";
import { Activity, Download, Square } from "lucide-react";
import type { AudioSignal } from "../lib/audio/audio";
import {
  channelReport,
  TRIAL_COUNT,
  type ChannelTrial,
} from "../lib/audio/channel-lab";
import { PROFILES } from "../lib/modem/modem";
import { download } from "../lib/product/download";

export function SignalLevel({ signal }: { signal: AudioSignal }) {
  const [peak, setPeak] = useState(0);
  useEffect(() => {
    const samples = new Float32Array(signal.analyser.fftSize);
    function measure() {
      signal.analyser.getFloatTimeDomainData(samples);
      let max = 0;
      for (const sample of samples) max = Math.max(max, Math.abs(sample));
      setPeak(max);
    }
    measure();
    const timer = setInterval(measure, 250);
    return () => clearInterval(timer);
  }, [signal]);

  return (
    <span className={peak >= 0.99 ? "over" : undefined}>
      Peak {peak ? (20 * Math.log10(peak)).toFixed(1) : "−∞"} dBFS
      {peak >= 0.99 && " · near full scale"}
    </span>
  );
}

export function Diagnostics({
  trials,
  running,
  stopped,
  error,
  busy,
  onRun,
  onStop,
}: {
  trials: ChannelTrial[];
  running: boolean;
  stopped: boolean;
  error?: string;
  busy: boolean;
  onRun: () => void;
  onStop: () => void;
}) {
  const matches = trials.filter(
    ({ outcome }) => outcome === "exact match",
  ).length;
  return (
    <section
      className="panel product-panel"
      id="diagnostics"
      aria-labelledby="diagnostics-title"
    >
      <div className="panel-head">
        <span className="instrument">
          <Activity size={21} />
        </span>
        <div>
          <h2 id="diagnostics-title">Channel diagnostics</h2>
          <p>
            Compare both audible profiles using two fixed messages and four PCM
            conditions. The test uses software loopback.
          </p>
        </div>
      </div>
      <div className="inline-controls">
        {running ? (
          <button className="button stop" onClick={onStop}>
            <Square size={16} /> Stop test
          </button>
        ) : (
          <button className="button secondary" onClick={onRun} disabled={busy}>
            Run channel test
          </button>
        )}
        <button
          className="button secondary"
          disabled={running || trials.length === 0}
          onClick={() => {
            const blob = new Blob(
              [JSON.stringify(channelReport(trials), null, 2)],
              { type: "application/json" },
            );
            download(blob, "ghostsignal-channel-report.json");
          }}
        >
          <Download size={16} /> Export channel report
        </button>
      </div>
      {(running || stopped || trials.length > 0) && (
        <p className="helper" role="status">
          {stopped && "Test stopped. "}
          {trials.length}/{TRIAL_COUNT} trials · {matches} exact matches
        </p>
      )}
      {error && (
        <p className="over" role="alert">
          {error}
        </p>
      )}
      {trials.length > 0 && (
        <div
          className="table-scroll"
          role="region"
          aria-label="Software loopback results"
          tabIndex={0}
        >
          <table className="channel-results">
            <caption className="sr-only">Software PCM loopback results</caption>
            <thead>
              <tr>
                <th scope="col">Profile</th>
                <th scope="col">Bytes</th>
                <th scope="col">Channel</th>
                <th scope="col">Audio time</th>
                <th scope="col">Clipped</th>
                <th scope="col">Decode</th>
              </tr>
            </thead>
            <tbody>
              {trials.map((trial) => (
                <tr key={`${trial.profile}/${trial.bytes}/${trial.condition}`}>
                  <td>{PROFILES[trial.profile].label}</td>
                  <td>{trial.bytes}</td>
                  <td>
                    {trial.condition}
                    {trial.gainDb !== 0 && ` (${trial.gainDb} dB)`}
                    {trial.snrDb !== null && ` (${trial.snrDb} dB SNR)`}
                  </td>
                  <td>{trial.durationSeconds.toFixed(2)} s</td>
                  <td>
                    {((100 * trial.clippedSamples) / trial.samples).toFixed(1)}%
                  </td>
                  <td
                    className={
                      trial.outcome === "exact match"
                        ? "decode-match"
                        : undefined
                    }
                  >
                    {trial.outcome}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
