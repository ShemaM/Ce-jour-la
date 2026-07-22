import { Episode, EpisodeStatus } from "@/types";
import { FC } from "react";

interface ProcessingOverlayProps {
  episode: Episode;
}

const statusInfo: { [key in EpisodeStatus]?: { message: string, progress: number } } = {
  [EpisodeStatus.DRAFT]: { message: "Submitting to processing queue...", progress: 10 },
  [EpisodeStatus.PROCESSING_AI]: { message: "AI is segmenting script & translating...", progress: 45 },
  [EpisodeStatus.REVIEW]: { message: "Processing complete! Ready for review.", progress: 100 },
  [EpisodeStatus.FAILED]: { message: "Processing failed. Please check logs.", progress: 100 },
};

export const ProcessingOverlay: FC<ProcessingOverlayProps> = ({ episode }) => {
  const info = statusInfo[episode.status] || { message: "Processing...", progress: 0 };
  const isComplete = episode.status === EpisodeStatus.REVIEW || episode.status === EpisodeStatus.FAILED;
  const barColor = episode.status === EpisodeStatus.FAILED ? 'bg-red-500' : 'bg-amber-500';

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-lg z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md text-center">
        <h2 className="text-2xl font-bold text-white mb-3">
          {isComplete ? "Finished!" : "Processing Episode"}
        </h2>
        <p className="text-zinc-400 mb-8">
          {info.message}
        </p>

        <div className="w-full bg-zinc-800 rounded-full h-2.5">
          <div
            className={`${barColor} h-2.5 rounded-full transition-all duration-500 ease-out`}
            style={{ width: `${info.progress}%` }}
          ></div>
        </div>

        <p className="text-xs font-mono text-zinc-500 mt-4 uppercase tracking-widest">
          Status: {episode.status.replace(/_/g, ' ')}
        </p>
      </div>
    </div>
  );
};