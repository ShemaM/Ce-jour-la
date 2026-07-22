/**
 * Aligns with the Django `Episode.Status` choices in `core/models.py`.
 */
export enum EpisodeStatus {
  DRAFT = 'DRAFT',
  PROCESSING_AI = 'PROCESSING_AI',
  REVIEW = 'READY_FOR_REVIEW',
  RENDERING = 'RENDERING_VIDEO',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

/**
 * Aligns with the Django `Shot.ShotType` choices.
 */
export enum ShotType {
  MAP = 'MAP',
  ARCHIVAL = 'ARCHIVAL_MEDIA',
  TEXT = 'TEXT_CARD',
}

/**
 * Aligns with the Django `Shot.ShotTone` choices.
 */
export enum ShotTone {
  TENSE = 'TENSE',
  CHAOTIC = 'CHAOTIC',
  SOMBRE = 'SOMBRE',
  RELIEF = 'RELIEF',
}

export interface Shot {
  id: string;
  sequence_order: number;
  narrator_script: string;
  subtitle_text: string;
  audio_url: string | null;
  audio_duration_sec: number | null;
  type: ShotType;
  tone: ShotTone;
  location_key: string | null;
  media_asset_url: string | null;
  matched_media_asset_url?: string | null;
}

export interface Episode {
  id: string;
  title: string;
  raw_script_fr: string;
  status: EpisodeStatus;
  progress_step?: string;
  source_language?: 'EN' | 'FR';
  caption?: string;
  background_score?: string | null;
  rendered_video_url?: string | null;
  shots: Shot[];
  created_at: string;
}

export interface MusicTrack {
  name: string;
  path: string;
}