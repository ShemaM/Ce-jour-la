"use client";

import { useState, useEffect, FormEvent, useCallback } from "react";
import { Episode, EpisodeStatus as EpisodeStatusEnum, MusicTrack } from "@/types";
import { createEpisode, pollEpisodeStatus, getMusicTracks, API_BASE_URL } from "./api";
import CustomAudioPlayer from "./CustomAudioPlayer";

const PROGRESS_STEPS = [
  { key: "reading_story", label: "Reading story" },
  { key: "writing_narration", label: "Writing narration" },
  { key: "matching_photos", label: "Matching photos" },
  { key: "recording_voice", label: "Recording voiceover" },
  { key: "syncing_captions", label: "Syncing captions" },
  { key: "rendering_video", label: "Rendering video" },
];

const getProgressMessage = (episode: Episode | null): string => {
  if (!episode?.progress_step) return "Preparing...";
  const currentStep = PROGRESS_STEPS.find(s => s.key === episode.progress_step);
  return currentStep ? `${currentStep.label}...` : "Processing...";
};

export default function Home() {
  const [pageState, setPageState] = useState<"input" | "processing" | "result">("input");
  const [activeEpisode, setActiveEpisode] = useState<Episode | null>(null);
  const [title, setTitle] = useState("");
  const [script, setScript] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [musicTracks, setMusicTracks] = useState<MusicTrack[]>([]);
  const [selectedMusic, setSelectedMusic] = useState<string>("");
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [caption, setCaption] = useState("");

  const resetToInput = useCallback(() => {
    setPageState("input");
    setActiveEpisode(null); // Reset active episode
    setTitle("");
    setScript("");
    setImages([]);
    setLabels([]);
    setImagePreviews([]);
    const defaultTrack = musicTracks.find((t) => t.name === "Default");
    if (defaultTrack) setSelectedMusic(defaultTrack.path);
    else setSelectedMusic("");
    setIsSubmitting(false);
  }, [musicTracks]);

  useEffect(() => {
    if (activeEpisode) {
      // Defer state updates to avoid synchronous cascading renders
      requestAnimationFrame(() => {
        if (activeEpisode.status === EpisodeStatusEnum.COMPLETED) {
          setPageState("result");
          setCaption(activeEpisode.caption || "");
        } else if (activeEpisode.status === EpisodeStatusEnum.FAILED) {
          alert("Video creation failed. Please try again.");
          resetToInput(); // Call the function
        } 
      });
    }
  }, [activeEpisode, resetToInput]);

  useEffect(() => {
    async function fetchMusic() {
      try {
        const tracks = await getMusicTracks();
        setMusicTracks(tracks);
        // Set default selection if available
        const defaultTrack = tracks.find(t => t.name === 'Default');
        if (defaultTrack) setSelectedMusic(defaultTrack.path);
      } catch (error) {
        console.error("Could not fetch music tracks:", error);
      }
    }
    fetchMusic();
  }, []);

  useEffect(() => {
    // Defer state updates to avoid synchronous cascading renders
    requestAnimationFrame(() => {
      if (selectedMusic) {
        // This should be configured more robustly, e.g. via a single env var for the backend root.
        const backendRoot = API_BASE_URL.replace("/api", "");
        // The path from the API is relative to the media root, e.g., 'music/track.mp3'
        setPreviewAudioUrl(`${backendRoot}/media/${selectedMusic}`);
      } else {
        setPreviewAudioUrl(null);
      }
    });
  }, [selectedMusic]);

  useEffect(() => {
    // Create blob URLs for new files to show previews
    requestAnimationFrame(() => {
      const newImagePreviews = images.map(file => URL.createObjectURL(file));
      setImagePreviews(newImagePreviews);

      // Cleanup function to revoke blob URLs and prevent memory leaks
      return () => {
          newImagePreviews.forEach(url => URL.revokeObjectURL(url));
      };
    });
  }, [images]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setImages(prev => [...prev, ...newFiles]);
      setLabels(prev => [...prev, ...newFiles.map(() => "")]);
    }
  };

  const handleLabelChange = (index: number, value: string) => {
    setLabels(prev => {
      const newLabels = [...prev];
      newLabels[index] = value;
      return newLabels;
    });
  };

  const handleCreateVideo = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !script.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const episode = await createEpisode(title, script, images, labels, selectedMusic);
      
      setActiveEpisode(episode);
      setPageState("processing");

      pollEpisodeStatus(episode.id, (updatedEpisode) => {
        setActiveEpisode(updatedEpisode);
      });
    } catch (error) {
      console.error("Failed to create episode:", error);
      alert("There was an error starting the video creation process.");
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-navy text-body flex flex-col items-center py-12 px-4 sm:px-6 lg:p-8 font-sans">
      <div className="w-full max-w-[460px] text-center">
        <header className="mb-8">
          {/* You can replace this with an SVG logo */}
          <h1 className="text-5xl font-serif tracking-tight text-gold">
            Ce Jour-Là
          </h1>
          <p className="text-muted mt-2">
            Transform testimony into powerful visual stories.
          </p>
        </header>

        {pageState === "input" && (
          <form onSubmit={handleCreateVideo} className="space-y-6 text-left">
            <div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-surface border border-border rounded-xl text-white placeholder:text-muted px-4 py-3 focus:outline-none focus:ring-2 focus:ring-gold"
                placeholder="Enter video title..."
                required
              />
            </div>
            <div>
              <textarea
                value={script}
                onChange={(e) => setScript(e.target.value)}
                className="w-full h-64 bg-surface border border-border rounded-xl text-white placeholder:text-muted px-4 py-3 resize-none focus:outline-none focus:ring-2 focus:ring-gold"
                placeholder="Paste your script here (English or French)..."
                required
              />
            </div>
            <div className="space-y-4">
              <label htmlFor="file-upload" className="cursor-pointer block border-2 border-dashed border-border rounded-xl p-8 text-center hover:border-gold transition-colors">
                <svg className="mx-auto h-12 w-12 text-muted" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                </svg>
                <span className="mt-2 block text-sm font-semibold text-body">Click or drag photos here</span>
                <span className="mt-1 block text-xs text-muted">Add photos of people or places in your story</span>
              </label>
              <input id="file-upload" name="file-upload" type="file" className="sr-only" multiple onChange={handleFileChange} accept="image/png, image/jpeg, image/gif" />
              
              {images.length > 0 && (
                <div className="space-y-4">
                  {images.map((image, index) => (
                    <div key={index} className="flex items-start gap-4 bg-surface p-3 rounded-xl border border-border">
                      <img src={imagePreviews[index]} alt={image.name} className="w-20 h-20 rounded-lg object-cover border border-border" />
                      <div className="flex-grow">
                        <input
                          type="text"
                          placeholder="Add a label (e.g., person's name)"
                          value={labels[index]}
                          onChange={(e) => handleLabelChange(index, e.target.value)}
                          className="w-full bg-navy border border-border rounded-xl text-white placeholder:text-muted px-4 py-3 focus:outline-none focus:ring-2 focus:ring-gold"
                        />
                        <p className="text-xs text-muted mt-1 truncate">{image.name}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label htmlFor="music-select" className="block text-sm font-medium text-body mb-2">
                Background Music
              </label>
              <select
                id="music-select"
                value={selectedMusic}
                onChange={(e) => setSelectedMusic(e.target.value)}
                className="w-full bg-surface border border-border rounded-xl text-white placeholder:text-muted px-4 py-3 focus:outline-none focus:ring-2 focus:ring-gold"
                disabled={musicTracks.length === 0}
              >
                {musicTracks.map((track) => (
                  <option key={track.path} value={track.path}>{track.name}</option>
                ))}
              </select>
              {previewAudioUrl && (
                <div className="mt-4">
                  <CustomAudioPlayer key={previewAudioUrl} src={previewAudioUrl} />
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={isSubmitting || !script.trim() || !title.trim()}
              className="w-full bg-gold text-navy font-medium rounded-xl py-3 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-navy focus:ring-gold disabled:bg-muted disabled:text-surface disabled:cursor-not-allowed"
            >
              {isSubmitting ? "Creating..." : "Create Video"}
            </button>
          </form>
        )}

        {pageState === "processing" && (
          <div className="w-full p-8 bg-surface border border-border rounded-xl">
            <h2 className="text-2xl font-bold text-gold">Creating your video</h2>
            <p className="text-muted mt-2">Usually takes about 1-3 minutes.</p>
            <div className="mt-6 text-left space-y-3">
              {PROGRESS_STEPS.map((step, index) => {
                const currentIndex = activeEpisode?.progress_step ? PROGRESS_STEPS.findIndex(s => s.key === activeEpisode.progress_step) : -1;
                const isCompleted = index < currentIndex;
                const isActive = index === currentIndex;
                return (
                  <div key={step.key} className={`flex items-center transition-opacity ${isActive || isCompleted ? 'opacity-100' : 'opacity-50'}`}>
                    <div className="w-5 h-5 mr-3 flex items-center justify-center">
                      {isCompleted ? <span className="text-green-400">✓</span> : isActive ? <div className="w-2.5 h-2.5 bg-gold rounded-full animate-pulse"></div> : <div className="w-2.5 h-2.5 bg-border rounded-full"></div>}
                    </div>
                    <span className={isCompleted ? "text-muted line-through" : "text-body"}>{step.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {pageState === "result" && activeEpisode && (
          <div className="w-full">
            <div className="aspect-video bg-black rounded-lg overflow-hidden border-2 border-border shadow-lg">
              {activeEpisode.rendered_video_url ? (
                <video src={activeEpisode.rendered_video_url} controls className="w-full h-full" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <p>Error: Video URL not found.</p>
                </div>
              )}
            </div>
            
            <div className="mt-6 text-left">
              <label htmlFor="caption" className="block text-sm font-medium text-body mb-1">TikTok Caption</label>
              <textarea
                id="caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full p-3 bg-surface border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-gold"
                rows={3}
              />
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <a
                href={activeEpisode.rendered_video_url || "#"}
                download={`ce-jour-la-${activeEpisode.id}.mp4`}
                className="px-6 py-3 bg-surface text-body font-bold text-lg rounded-xl hover:bg-border transition-colors text-center"
              >
                Download
              </a>
              <button
                onClick={() => alert("'Share on TikTok' functionality will be available soon.")}
                className="px-6 py-3 bg-gold text-navy font-bold text-lg rounded-xl hover:bg-yellow-300 transition-colors"
              >
                Share on TikTok
              </button>
            </div>
            <button onClick={resetToInput} className="mt-8 text-muted hover:text-gold transition-colors">
              Create another video
            </button>
          </div>
        )}
      </div>
    </main>
  );
}