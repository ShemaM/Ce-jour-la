export interface ToneStyle {
  background: string;
  accent: string;
  pacing_camera: string;
  music_direction: string;
}

export const TONE_DESIGN_TABLE: Record<string, ToneStyle> = {
  TENSE: {
    background: '#0A2A47', // deep navy
    accent: '#6E8CAA',
    pacing_camera: 'slow push-in, minimal cuts',
    music_direction: 'low drone or silence',
  },
  CHAOTIC: {
    background: '#5C0E14', // deep red
    accent: '#CE1021',
    pacing_camera: 'fast cuts, handheld shake',
    music_direction: 'tense percussion',
  },
  SOMBRE: {
    background: '#1E3A52', // muted blue-gray
    accent: '#B9D3EA',
    pacing_camera: 'static hold, slow',
    music_direction: 'sparse piano',
  },
  RELIEF: {
    background: '#4A3B0A', // deep gold
    accent: '#F7D618',
    pacing_camera: 'slow pull-out',
    music_direction: 'warm strings, gentle resolution',
  },
};