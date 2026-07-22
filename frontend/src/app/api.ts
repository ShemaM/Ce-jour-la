import { Episode, EpisodeStatus, MusicTrack } from "@/types";

const API_ROOT_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000";
export const API_BASE_URL = `${API_ROOT_URL}/api`;
export const MEDIA_BASE_URL = API_ROOT_URL;

/**
 * Fetches all episodes from the backend.
 * @returns A promise that resolves to an array of episodes.
 */
export async function getEpisodes(): Promise<Episode[]> {
  const response = await fetch(`${API_BASE_URL}/episodes/`);
  if (!response.ok) {
    throw new Error("Failed to fetch episodes.");
  }
  return response.json();
}

/**
 * Fetches a single episode by its ID.
 * @param episodeId The UUID of the episode.
 * @returns A promise that resolves to a single episode.
 */
export async function getEpisode(episodeId: string): Promise<Episode> {
  const response = await fetch(`${API_BASE_URL}/episodes/${episodeId}/`);
  if (!response.ok) {
    throw new Error(`Failed to fetch episode ${episodeId}.`);
  }
  return response.json();
}

/**
 * Fetches available music tracks.
 * @returns A promise that resolves to an array of music tracks.
 */
export async function getMusicTracks(): Promise<MusicTrack[]> {
  const response = await fetch(`${API_BASE_URL}/music-tracks/`);
  if (!response.ok) {
    throw new Error("Failed to fetch music tracks.");
  }
  return response.json();
}

/**
 * Creates a new episode.
 * @param title The title of the episode.
 * @param raw_script The raw script in English or French.
 * @param images An array of image files to upload.
 * @param labels An array of labels corresponding to the images.
 * @param background_score The path to the selected background music track.
 * @returns A promise that resolves to the newly created episode.
 */
export async function createEpisode(title: string, raw_script: string, images: File[], labels: string[], background_score?: string): Promise<Episode> {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('raw_script_fr', raw_script);
  images.forEach((image, index) => {
    formData.append('images', image);
    formData.append('labels', labels[index] || '');
  });
  if (background_score) {
    formData.append('background_score', background_score);
  }

  const response = await fetch(`${API_BASE_URL}/episodes/`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorBody = await response.text();
    try {
      const errorData = JSON.parse(errorBody);
      throw new Error(errorData.detail || "Failed to create episode.");
    } catch (e) {
      console.error("Server returned a non-JSON error response:", errorBody.substring(0, 500));
      throw new Error("Failed to create episode: The server returned an unexpected error. Check the backend logs and ensure it's running.");
    }
  }
  
  return response.json();
}

/**
 * Triggers the final video rendering for an episode.
 * @param episodeId The ID of the episode to render.
 * @returns A promise that resolves to the updated episode data.
 */
export async function renderEpisode(episodeId: string): Promise<Episode> {
  const response = await fetch(`${API_BASE_URL}/episodes/${episodeId}/render-video/`, {
    method: 'POST',
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.detail || errorData.error || "Failed to start video rendering.");
  }

  return response.json();
}

/**
 * Polls an episode's status until it's no longer processing.
 * @param episodeId The ID of the episode to poll.
 * @param onUpdate Callback function to receive the updated episode.
 */
export function pollEpisodeStatus(episodeId: string, onUpdate: (episode: Episode) => void) {
  const intervalId = setInterval(async () => {
    try {
      const episode = await getEpisode(episodeId);
      onUpdate(episode);

      // Stop polling when the episode is ready for review or has reached a final state.
      const isFinished = [
        EpisodeStatus.COMPLETED,
        EpisodeStatus.FAILED,
        EpisodeStatus.REVIEW, // Stop to allow user interaction
      ].includes(episode.status);

      if (isFinished) {
        clearInterval(intervalId);
      }
    } catch (error) {
      console.error("Polling error:", error);
      clearInterval(intervalId);
    }
  }, 3000);

  return () => clearInterval(intervalId);
}