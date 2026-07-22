"use client";

import { useState } from 'react';
import { Episode, EpisodeStatus } from "@/types";
import { ShotCard } from "./ShotCard";

interface EpisodeListProps {
  episodes: Episode[];
}

const statusStyles: { [key in EpisodeStatus]: { badge: string; text: string } } = {
  [EpisodeStatus.DRAFT]: { badge: 'bg-sky-800/50 border-sky-700/60', text: 'text-sky-300' },
  [EpisodeStatus.PROCESSING_AI]: { badge: 'bg-blue-500/20 border-blue-500/30', text: 'text-blue-400 animate-pulse' },
  [EpisodeStatus.READY_FOR_REVIEW]: { badge: 'bg-yellow-500/20 border-yellow-500/30', text: 'text-yellow-300' },
  [EpisodeStatus.RENDERING_VIDEO]: { badge: 'bg-red-600/30 border-red-600/40', text: 'text-red-300 animate-pulse' },
  [EpisodeStatus.COMPLETED]: { badge: 'bg-yellow-400/30 border-yellow-400/50', text: 'text-yellow-200' },
  [EpisodeStatus.FAILED]: { badge: 'bg-red-500/30 border-red-500/40', text: 'text-red-300' },
};

const StatusBadge = ({ status }: { status: EpisodeStatus }) => {
  const styles = statusStyles[status] || statusStyles[EpisodeStatus.FAILED];
  return (
    <span className={`px-3 py-1 ${styles.badge} ${styles.text} text-xs font-mono rounded-full uppercase border`}>
      {status.replaceAll('_', ' ')}
    </span>
  );
};

export const EpisodeList = ({ episodes }: EpisodeListProps) => {
  const [expandedEpisodeId, setExpandedEpisodeId] = useState<string | null>(episodes[0]?.id || null);

  if (episodes.length === 0) {
    return (
      <div className="text-center py-20">
        <h3 className="text-xl font-semibold text-sky-300">No Episodes Found</h3>
        <p className="text-sky-400 mt-2">Click &quot;New Episode&quot; to create your first visual story.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {episodes.map((episode) => {
        const isExpanded = expandedEpisodeId === episode.id;
        return (
          <section 
            key={episode.id} 
            className="bg-sky-900/50 border border-sky-800 rounded-xl shadow-lg transition-all duration-300"
          >
            <header 
              className="p-4 sm:p-6 cursor-pointer hover:bg-sky-800/20 rounded-t-xl"
              onClick={() => setExpandedEpisodeId(isExpanded ? null : episode.id)}
            >
              <div className="flex justify-between items-center">
                <h2 className="text-xl sm:text-2xl font-bold text-yellow-400">{episode.title}</h2>
                <StatusBadge status={episode.status} />
              </div>
              <p className="text-sky-300 text-sm italic mt-3 line-clamp-2" title={episode.raw_script_fr}>
                &ldquo;{episode.raw_script_fr}&rdquo;

              </p>
            </header>

            {isExpanded && (
              <div className="border-t border-sky-800 p-4 sm:p-6">
                <h3 className="text-lg font-semibold text-sky-200 mb-6">
                  AI-Segmented Shots ({episode.shots.length})
                </h3>
                
                {/* Timeline Container */}
                <div className="relative pl-6 space-y-10 before:absolute before:left-0 before:top-0 before:h-full before:w-0.5 before:bg-sky-700/50">
                  {episode.shots.length > 0 ? (
                    episode.shots.map((shot) => (
                      <div key={shot.id} className="relative">
                        {/* Timeline Dot */}
                        <div className="absolute -left-[34px] top-1 h-4 w-4 rounded-full bg-yellow-400 border-4 border-sky-950"></div>
                        <ShotCard shot={shot} />
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 bg-sky-950/50 rounded-lg">
                      <p className="text-sky-400">
                        {episode.status === EpisodeStatus.PROCESSING_AI || episode.status === EpisodeStatus.DRAFT
                          ? "AI is processing the script... shots will appear here soon."
                          : "No shots were generated for this episode."}

                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};