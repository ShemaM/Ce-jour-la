import { Shot } from "@/types";
import CustomAudioPlayer from "./CustomAudioPlayer";
import { API_BASE_URL } from "./api";

interface ShotCardProps {
  shot: Shot;
}

export const ShotCard = ({ shot }: ShotCardProps) => {
  const scriptWordCount = shot.narrator_script.split(/\s+/).length;
  const backendRoot = API_BASE_URL.replace("/api", "");


  return (
    <div className="bg-zinc-950/50 border border-zinc-800 p-4 rounded-lg">
      <div className="flex justify-between items-start mb-4">
        <span className="text-sm text-zinc-500 font-semibold font-mono">
          SHOT #{shot.sequence_order}
        </span>
        <div className="flex items-center gap-x-3 text-xs font-mono">
          <span className="px-2 py-1 bg-zinc-800 text-zinc-400 rounded">{shot.type}</span>
          <span className="px-2 py-1 bg-zinc-800 text-zinc-400 rounded">{shot.tone}</span>
          {shot.audio_duration_sec && (
            <span className="px-2 py-1 bg-zinc-800 text-amber-400 rounded">{shot.audio_duration_sec.toFixed(1)}s</span>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* Left Side: French Script */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <h4 className="text-xs font-semibold uppercase text-zinc-400">French Narration</h4>
            <span className="text-xs text-zinc-500">{scriptWordCount} words</span>
          </div>
          <p className="text-sm text-zinc-300 font-medium bg-zinc-900/70 p-3 rounded-md h-full">
            {shot.narrator_script}

          </p>
        </div>

        {/* Right Side: English Subtitle */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase text-zinc-400">English Subtitle</h4>
          <p className="text-sm text-amber-300/90 bg-amber-950/30 border border-amber-500/20 p-3 rounded-md italic h-full">
            &ldquo;{shot.subtitle_text}&rdquo;

          </p>
        </div>
      </div>

      {shot.audio_url && (
        <div className="mt-4 pt-4 border-t border-zinc-800/50">
          <CustomAudioPlayer src={`${backendRoot}${shot.audio_url}`} />
        </div>
      )}
    </div>
  );
};