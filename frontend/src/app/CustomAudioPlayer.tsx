"use client";

import { useState, useRef, useEffect, MouseEvent } from 'react';

interface CustomAudioPlayerProps {
  src: string;
}

const formatTime = (time: number) => {
  if (isNaN(time) || time === 0) return '0:00';
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

const CustomAudioPlayer: React.FC<CustomAudioPlayerProps> = ({ src }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const setAudioData = () => {
      setDuration(audio.duration);
      setCurrentTime(audio.currentTime);
    };

    const setAudioTime = () => setCurrentTime(audio.currentTime);
    const handleEnded = () => setIsPlaying(false);

    audio.addEventListener('loadedmetadata', setAudioData);
    audio.addEventListener('timeupdate', setAudioTime);
    audio.addEventListener('ended', handleEnded);

    // Auto-play when component mounts or src changes
    audio.play().catch(e => console.error("Autoplay was prevented:", e));

    return () => {
      audio.removeEventListener('loadedmetadata', setAudioData);
      audio.removeEventListener('timeupdate', setAudioTime);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [src]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume;
      audio.muted = isMuted;
    }
  }, [volume, isMuted]);

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
    } else {
      audio.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleProgressClick = (e: MouseEvent<HTMLDivElement>) => {
    const progressBar = progressBarRef.current;
    const audio = audioRef.current;
    if (!progressBar || !audio || !audio.duration) return;

    const rect = progressBar.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = progressBar.clientWidth;
    audio.currentTime = (clickX / width) * audio.duration;
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);
    if (newVolume > 0) {
      setIsMuted(false);
    }
  };

  const toggleMute = () => {
    const effectivelyMuted = isMuted || volume === 0;
    if (effectivelyMuted) {
      setIsMuted(false);
      // If volume was 0, restore it to a sensible level
      if (volume === 0) {
        setVolume(0.5);
      }
    } else {
      setIsMuted(true);
    }
  };

  const progressPercentage = duration > 0 ? (currentTime / duration) * 100 : 0;
  const isEffectivelyMuted = isMuted || volume === 0;

  return (
    <div className="flex items-center gap-3 p-3 bg-zinc-800/70 border border-zinc-700 rounded-lg">
      <audio ref={audioRef} src={src} preload="metadata" />
      <button
        onClick={togglePlayPause}
        className="relative flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-full bg-[#F7D618] text-[#0A2A47] hover:bg-yellow-300 transition-colors focus:outline-none focus:ring-2 focus:ring-yellow-400"
        aria-label={isPlaying ? 'Pause' : 'Play'}
      >
        <span className={`absolute transition-opacity duration-200 ${isPlaying ? 'opacity-100' : 'opacity-0'}`}>
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M6 5h2v10H6V5zm6 0h2v10h-2V5z"/></svg>
        </span>
        <span className={`absolute transition-opacity duration-200 ${!isPlaying ? 'opacity-100' : 'opacity-0'}`}>
          <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 20 20"><path d="M8 5v10l7-5-7-5z"/></svg>
        </span>
      </button>
      <div className="flex-grow flex items-center gap-3">
        <span className="text-xs text-zinc-400 w-10 text-right">{formatTime(currentTime)}</span>
        <div ref={progressBarRef} onClick={handleProgressClick} className="w-full bg-zinc-600 rounded-full h-2 cursor-pointer">
          <div className="bg-[#F7D618] h-2 rounded-full transition-all duration-150 ease-linear" style={{ width: `${progressPercentage}%` }} />
        </div>
        <span className="text-xs text-zinc-400 w-10">{formatTime(duration)}</span>
      </div>
      <div className="flex items-center gap-2 w-28 flex-shrink-0">
        <button onClick={toggleMute} className="relative w-6 h-6 text-zinc-400 hover:text-white focus:outline-none" aria-label={isEffectivelyMuted ? 'Unmute' : 'Mute'}>
          <span className={`absolute inset-0 transition-opacity duration-200 ${isEffectivelyMuted ? 'opacity-100' : 'opacity-0'}`}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.66 1.905H6.44l4.5 4.5c.944.945 2.56.276 2.56-1.06V4.06Z" />
                <path d="M16.313 16.313a.75.75 0 0 1-1.06-1.06l4.5-4.5a.75.75 0 0 1 1.06 1.06l-4.5 4.5Z" />
                <path d="M19.753 10.753a.75.75 0 0 1 0 1.06l-4.5 4.5a.75.75 0 0 1-1.06-1.06l4.5-4.5a.75.75 0 0 1 1.06 0Z" />
              </svg>
          </span>
          <span className={`absolute inset-0 transition-opacity duration-200 ${!isEffectivelyMuted ? 'opacity-100' : 'opacity-0'}`}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.66 1.905H6.44l4.5 4.5c.944.945 2.56.276 2.56-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
                <path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.06Z" />
              </svg>
          </span>
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={isEffectivelyMuted ? 0 : volume}
          onChange={handleVolumeChange}
          className="w-full h-1.5 bg-zinc-600 rounded-full appearance-none cursor-pointer accent-[#F7D618]"
          aria-label="volume"
        />
      </div>
    </div>
  );
};

export default CustomAudioPlayer;