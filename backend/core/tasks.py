import os
import logging
import asyncio
from celery import shared_task, Task, chain
from openai import OpenAI, RateLimitError, APITimeoutError
from pydantic import BaseModel, Field
from typing import List, Optional
from mutagen.mp3 import MP3
import edge_tts
from django.conf import settings
from django.db import transaction

from .models import Episode, Shot, MediaAsset

# --- MoviePy 1.x imports ---
from moviepy.editor import (
    ImageClip,
    TextClip,
    ColorClip,
    AudioFileClip,
    CompositeVideoClip,
    CompositeAudioClip,
    concatenate_videoclips,
)
from moviepy.video.fx.crop import crop
from moviepy.audio.fx.audio_loop import audio_loop

logger = logging.getLogger(__name__)

# Tone -> cinematic design, matching the DRC-flag-derived brand palette used
# in the frontend (see globals.css @theme: navy #0A2A47, gold #F7D618, etc.)
# Each tone has a background (the tone-card fill / Ken Burns backdrop) and an
# accent (used for the thin rule above the subtitle bar).
TONE_DESIGN_TABLE = {
    "TENSE":   {"bg_color": "#0A2A47", "accent_color": "#6E8CAA"},  # deep navy / slate-blue
    "CHAOTIC": {"bg_color": "#5C0E14", "accent_color": "#CE1021"},  # deep red / bright red
    "SOMBRE":  {"bg_color": "#1E3A52", "accent_color": "#B9D3EA"},  # muted blue-gray / pale blue
    "RELIEF":  {"bg_color": "#4A3B0A", "accent_color": "#F7D618"},  # deep gold / bright gold
    "DEFAULT": {"bg_color": "#0A2A47", "accent_color": "#6E8CAA"},  # falls back to brand navy, not an off-brand black
}

# --- API & Voice Configuration ---
TTS_PROVIDER = os.getenv("TTS_PROVIDER", "edge")
TTS_VOICE = os.getenv("TTS_VOICE", "fr-FR-HenriNeural") # Default: French

def hex_to_rgb(hex_color):
    """ColorClip requires an (R, G, B) integer tuple, not a hex string."""
    hex_color = hex_color.lstrip('#')
    return tuple(int(hex_color[i:i+2], 16) for i in (0, 2, 4))

# --- Video Rendering Utilities ---

async def _generate_edge_tts_audio(text: str, voice: str, output_path: str):
    """Asynchronously generates audio using edge-tts."""
    communicate = edge_tts.Communicate(text, voice)
    await communicate.save(output_path)

def generate_audio_with_edge_tts(text: str, voice: str, output_path: str):
    """
    Synchronous wrapper to call the async edge-tts generation function.
    This is necessary to run async code from a synchronous Celery task.
    """
    try:
        asyncio.run(_generate_edge_tts_audio(text, voice, output_path))
        logger.info(f"Successfully generated TTS audio at {output_path}")
    except Exception as e:
        logger.error(f"Edge-TTS generation failed for path {output_path}: {e}")
        raise # Re-raise the exception so the Celery base task can handle it

def create_ken_burns_background(shot: Shot, duration: float, target_size: tuple, zoom_factor: float = 1.1):
    """
    Creates a background clip with a Ken Burns (pan and zoom) effect.
    Uses a matched photo if available, otherwise falls back to a colored tone card
    using the brand's tone->background color from TONE_DESIGN_TABLE.
    """
    video_w, video_h = target_size
    background_clip = None

    if shot.matched_media_asset and shot.matched_media_asset.image_file:
        image_path = shot.matched_media_asset.image_file.path
        try:
            img_clip = ImageClip(image_path).set_duration(duration)

            img_resized = img_clip.resized(height=video_h)
            if img_resized.w < video_w:
                img_resized = img_clip.resized(width=video_w)

            background_clip = crop(
                img_resized,
                width=video_w, height=video_h,
                x_center=img_resized.w / 2, y_center=img_resized.h / 2,
            )
        except Exception as e:
            logger.warning(f"Could not load image {image_path} for shot {shot.sequence_order}: {e}. Falling back to tone card.")
            background_clip = None

    if not background_clip:
        tone_info = TONE_DESIGN_TABLE.get(shot.tone, TONE_DESIGN_TABLE["DEFAULT"])
        background_clip = ColorClip(
            size=target_size,
            color=hex_to_rgb(tone_info['bg_color']),
            duration=duration
        )

    zoomed_clip = background_clip.resized(lambda t: 1 + (zoom_factor - 1) * (t / duration))
    final_clip = crop(zoomed_clip, width=video_w, height=video_h,
                      x_center=zoomed_clip.w / 2, y_center=zoomed_clip.h / 2,)

    return final_clip

def create_subtitle_clip(text: str, duration: float, target_size: tuple):
    """
    Creates a styled TextClip for subtitles. Bar stays dark/black regardless
    of tone - legibility across all four tone backgrounds matters more than
    tinting the bar itself, so the brand accent shows up via the rule above
    it instead (see create_tone_accent_line).
    """
    video_w, video_h = target_size
    font_path = os.path.join(settings.BASE_DIR, 'static', 'fonts', 'DejaVuSans-Bold.ttf')

    return TextClip(
        text=text,
        font_size=70, color='white', font=font_path,
        size=(int(video_w * 0.9), None), method='caption', align='center',
        bg_color='rgba(0,0,0,0.55)'
    ).set_duration(duration).set_position(('center', video_h * 0.8))

def create_tone_accent_line(tone: str, duration: float, target_size: tuple):
    """
    A thin tone-colored rule sitting just above the subtitle bar - the same
    visual motif as the accent stripe under the 'Ce jour-là' wordmark on the
    brand title card, so the video output and the brand identity read as the
    same product.
    """
    video_w, video_h = target_size
    tone_info = TONE_DESIGN_TABLE.get(tone, TONE_DESIGN_TABLE["DEFAULT"])
    accent_rgb = hex_to_rgb(tone_info["accent_color"])

    return ColorClip(
        size=(int(video_w * 0.22), 4),
        color=accent_rgb
    ).set_duration(duration).set_position(('center', video_h * 0.8 - 14))


# --- Celery Task Configuration & Base Classes ---

class EpisodeTask(Task):
    """A custom Task class to automatically handle failures and update Episode status."""
    def on_failure(self, exc, task_id, args, kwargs, einfo):
        episode_id = args[0] if args else kwargs.get('episode_id')
        if not episode_id:
            logger.error(f"Task {self.name} failed but could not extract episode_id. Args: {args}, Kwargs: {kwargs}")
            return

        logger.exception(f"Task {self.name}[{task_id}] failed for episode {episode_id}: {exc}")
        try:
            Episode.objects.filter(id=episode_id).update(status=Episode.Status.FAILED, progress_step="FAILED")
        except Exception as e:
            logger.critical(f"CRITICAL: Could not update episode {episode_id} status to FAILED after task failure. Error: {e}")

# Initialize OpenAI client with retries
client = OpenAI(
    api_key=os.getenv("OPENAI_API_KEY", "mock-key-if-missing"),
    max_retries=3,
    timeout=90.0,
)


class ShotSchema(BaseModel):
    sequence_order: int = Field(description="The chronological order index of the scene starting from 1.")
    type: str = Field(description="Must be exactly one of: MAP, ARCHIVAL_MEDIA, TEXT_CARD")
    tone: str = Field(description="Must be exactly one of: TENSE, CHAOTIC, SOMBRE, RELIEF")
    narrator_script: str = Field(description="The exact chunk of the original script to be read by the narrator. Do not alter or summarize the core text.")
    subtitle_text: str = Field(description="A highly accurate translation of narrator_script into the other language (if original is French, this is English; if original is English, this is French).")
    location_key: Optional[str] = Field(None, description="Lowercase key of a city/region mentioned (e.g., 'bukavu', 'uvira', 'uvira-to-bukavu') to pull map visual assets.")

class EpisodeBreakdownSchema(BaseModel):
    source_language: str = Field(description="Detected language of the original script. Must be 'EN' or 'FR'.")
    shots: List[ShotSchema]

@shared_task(base=EpisodeTask, bind=True)
def process_raw_script_pipeline(self, episode_id: str):
    try:
        episode = Episode.objects.get(id=episode_id)
        episode.progress_step = "reading_story"
        episode.save(update_fields=['progress_step'])
        logger.info(f"Starting LLM script segmenter for Episode: {episode.title}")

        api_key = os.getenv("OPENAI_API_KEY")
        if not api_key or api_key == "mock-key-if-missing":
            logger.warning("Using mock parsing fallback because OPENAI_API_KEY is not set.")
            episode.source_language = 'FR'
            Shot.objects.get_or_create(
                episode=episode, sequence_order=1,
                defaults={
                    "type": Shot.ShotType.TEXT,
                    "tone": Shot.ShotTone.SOMBRE,
                    "narrator_script": episode.raw_script_fr,
                    "subtitle_text": "English subtitle placeholder (Set your OPENAI_API_KEY to parse)",
                }
            )
            episode.progress_step = "writing_narration"
            episode.save(update_fields=['progress_step', 'source_language'])
            logger.info("Finished mock script processing.")
            return episode_id

        # This can raise RateLimitError, APITimeoutError, etc.
        # The base class on_failure will catch them.
        completion = client.beta.chat.completions.parse(
            model="gpt-4o",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an expert historical documentary video editor. Your task is to take a raw "
                        "testimony script (which could be in English or French) and break it down sequentially into an array of scenes/shots. "
                        "First, detect the source language. Then, for each shot, keep the original narration script intact. "
                        "Translate the text into precise subtitles for the other language (FR to EN, or EN to FR). "
                        "Assign appropriate emotional tones and geographic location keys where maps apply."
                    )
                },
                {"role": "user", "content": episode.raw_script_fr}
            ],
            response_format=EpisodeBreakdownSchema,
        )

        parsed_data = completion.choices[0].message.parsed

        with transaction.atomic():
            episode.source_language = parsed_data.source_language
            episode.progress_step = "writing_narration"
            episode.caption = (episode.raw_script_fr[:200] + '...') if len(episode.raw_script_fr) > 200 else episode.raw_script_fr
            episode.save(update_fields=['source_language', 'progress_step', 'caption'])

            episode.shots.all().delete()

            shots_to_create = []
            for shot_data in parsed_data.shots:
                shot_type = shot_data.type if shot_data.type in Shot.ShotType.values else Shot.ShotType.TEXT
                shot_tone = shot_data.tone if shot_data.tone in Shot.ShotTone.values else Shot.ShotTone.SOMBRE

                shots_to_create.append(Shot(
                    episode=episode,
                    sequence_order=shot_data.sequence_order,
                    type=shot_type,
                    tone=shot_tone,
                    narrator_script=shot_data.narrator_script,
                    subtitle_text=shot_data.subtitle_text,
                    location_key=shot_data.location_key.lower() if shot_data.location_key else None,
                ))
            Shot.objects.bulk_create(shots_to_create)

        logger.info(f"Successfully split script into {len(parsed_data.shots)} shots for Episode: {episode.title}")
        return episode_id

    except Episode.DoesNotExist:
        logger.error(f"Episode with ID {episode_id} not found.")
        raise

@shared_task(base=EpisodeTask, bind=True)
def match_shot_media(self, episode_id: str):
    try:
        episode = Episode.objects.get(id=episode_id)
        episode.progress_step = "matching_photos"
        episode.save(update_fields=['progress_step'])

        shots = episode.shots.all()
        assets = episode.media_assets.all()

        if not assets.exists():
            logger.info(f"No media assets to match for Episode {episode_id}.")
            return episode_id

        for shot in shots:
            # This is O(N*M). For a small number of assets per episode, this is fine.
            # For larger projects, consider a more advanced text-matching algorithm
            # or pre-indexing asset labels.
            if shot.matched_media_asset:
                continue

            for asset in assets:
                label = asset.label.lower()
                match_in_location = shot.location_key and label in shot.location_key.lower()
                match_in_script = label in shot.narrator_script.lower()

                if match_in_location or match_in_script:
                    shot.matched_media_asset = asset
                    shot.save(update_fields=['matched_media_asset'])
                    logger.info(f"Matched asset '{asset.label}' to Shot {shot.sequence_order}")
                    break

        return episode_id
    except Episode.DoesNotExist:
        logger.error(f"Episode with ID {episode_id} not found in match_shot_media task.")
        raise

@shared_task(base=EpisodeTask, bind=True)
def generate_shot_voiceovers_pipeline(self, episode_id: str):
    try:
        episode = Episode.objects.get(id=episode_id)
        episode.progress_step = "recording_voice"
        episode.save(update_fields=['progress_step'])

        if TTS_PROVIDER != 'edge':
            logger.error(f"Unsupported TTS_PROVIDER: '{TTS_PROVIDER}'. Only 'edge' is supported.")
            raise ValueError(f"Unsupported TTS_PROVIDER: '{TTS_PROVIDER}'.")

        voice = TTS_VOICE
        logger.info(f"Using '{TTS_PROVIDER}' TTS provider with voice '{voice}'.")

        media_dir = os.path.join(settings.MEDIA_ROOT, 'audio', str(episode.id))
        os.makedirs(media_dir, exist_ok=True)

        shots = Shot.objects.filter(episode=episode).order_by('sequence_order')
        for shot in shots:
            if not shot.narrator_script:
                continue

            logger.info(f"Generating Edge-TTS audio for Shot #{shot.sequence_order}...")

            file_name = f"shot_{shot.sequence_order}.mp3"
            file_path = os.path.join(media_dir, file_name)

            # This will raise an exception on failure, which is caught by the outer try/except block.
            generate_audio_with_edge_tts(
                text=shot.narrator_script,
                voice=voice,
                output_path=file_path
            )

            relative_url = f"/media/audio/{episode.id}/{file_name}"
            shot.audio_url = relative_url

            try:
                audio = MP3(file_path)
                shot.audio_duration_sec = round(audio.info.length, 2)
            except Exception as e:
                logger.warning(f"Could not read audio duration for {file_path}: {e}. Falling back to estimation.")
                word_count = len(shot.narrator_script.split())
                shot.audio_duration_sec = max(2.5, round((word_count / 140) * 60, 1))

            shot.save(update_fields=['audio_url', 'audio_duration_sec'])
            logger.info(f"✓ Saved Shot #{shot.sequence_order} audio ({shot.audio_duration_sec}s)")

        logger.info(f"Successfully generated all voiceovers for Episode {episode.id}.")
        return episode_id

    except Episode.DoesNotExist:
        logger.error(f"Episode with ID {episode_id} not found in voiceover task.")
        raise
    except Exception as e: # Catch any exception, including from the TTS helper
        logger.error(f"Voiceover generation failed for episode {episode_id}: {e}")
        # The base class (EpisodeTask) will handle setting the episode status to FAILED.
        raise

@shared_task(base=EpisodeTask, bind=True)
def sync_captions(self, episode_id: str):
    """
    Placeholder task for caption synchronization. In a real implementation,
    this could involve using word-level timestamps from a service like Whisper
    to generate SRT/VTT files. For now, it serves as a progress marker.
    """
    try:
        episode = Episode.objects.get(id=episode_id)
        episode.progress_step = "syncing_captions"
        episode.save(update_fields=['progress_step'])
        logger.info(f"Caption sync step completed for Episode {episode_id}.")
        return episode_id
    except Episode.DoesNotExist:
        logger.error(f"Episode with ID {episode_id} not found in sync_captions task.")
        raise

@shared_task(base=EpisodeTask, bind=True)
def render_episode_video(self, episode_id: str):
    """Assembles all shots into a final video, applies audio, and marks the episode as COMPLETED."""
    video_segments = []
    audio_clips = []
    final_video = None
    
    try:
        episode = Episode.objects.select_related('background_score').get(id=episode_id)
        episode.status = Episode.Status.RENDERING_VIDEO
        episode.progress_step = "rendering_video"
        episode.save(update_fields=['status', 'progress_step'])

        # Use prefetch_related to get all shots and their related media assets in two queries
        shots = episode.shots.all().select_related('matched_media_asset').order_by('sequence_order')
        if not shots.exists():
            raise ValueError("No shots found to render for this episode.")

        logger.info(f"Starting video render for Episode {episode.id} with {shots.count()} shots.")

        video_segments = []
        target_size = (1080, 1920)
        total_duration = 0

        for shot in shots:
            if not shot.audio_duration_sec or not shot.audio_url:
                logger.warning(f"Skipping Shot {shot.sequence_order} due to missing audio/duration.")
                continue

            audio_path_relative = shot.audio_url.lstrip('/').replace('media/', '', 1)
            audio_full_path = os.path.join(settings.MEDIA_ROOT, audio_path_relative)
            if not os.path.exists(audio_full_path):
                logger.warning(f"Skipping Shot {shot.sequence_order} because audio file not found at {audio_full_path}")
                continue

            duration = shot.audio_duration_sec

            background_clip = create_ken_burns_background(shot, duration, target_size)
            subtitle_clip = create_subtitle_clip(shot.subtitle_text, duration, target_size)
            accent_line = create_tone_accent_line(shot.tone, duration, target_size)
            audio_clip = AudioFileClip(audio_full_path)
            audio_clips.append(audio_clip) # Track for cleanup

            shot_clip = CompositeVideoClip(
                [background_clip, accent_line, subtitle_clip],
                size=target_size
            ).set_audio(audio_clip).set_duration(duration)

            video_segments.append(shot_clip)
            total_duration += duration

        if not video_segments:
            raise ValueError("No valid shots could be processed to create a video.")

        final_video = concatenate_videoclips(video_segments, method="compose")

        # Add background music if specified
        if episode.background_score:
            music_path = os.path.join(settings.MEDIA_ROOT, episode.background_score)
            if os.path.exists(music_path):
                logger.info(f"Adding background music from {music_path}")
                try:
                    background_music = AudioFileClip(music_path)
                    looped_music = audio_loop(background_music, duration=total_duration).volumex(0.1)
                    audio_clips.append(background_music) # Track for cleanup
                    audio_clips.append(looped_music)

                    final_audio = CompositeAudioClip([final_video.audio, looped_music])
                    final_video = final_video.set_audio(final_audio)
                except Exception as e:
                    logger.warning(f"Could not add background music due to an error: {e}")
            else:
                logger.warning(f"Background music file not found at {music_path}, proceeding without music.")

        # --- Add Watermark ---
        # Assumes a watermark image is placed at 'static/images/watermark.png'
        watermark_path = os.path.join(settings.BASE_DIR, 'static', 'images', 'watermark.png')
        if os.path.exists(watermark_path):
            logger.info(f"Adding watermark from {watermark_path}")
            try:
                # Create a watermark clip, resize it, and position it at the bottom-right
                watermark_clip = (ImageClip(watermark_path)
                                  .set_duration(final_video.duration)
                                  .resize(height=80)  # Resize watermark to 80px height
                                  .set_pos(("right", "bottom"))
                                  .margin(right=40, bottom=40, opacity=0)) # Add 40px margin

                final_video = CompositeVideoClip([final_video, watermark_clip])
                # Add to a list for proper resource cleanup in the `finally` block
                audio_clips.append(watermark_clip)
            except Exception as e:
                logger.warning(f"Could not add watermark due to an error: {e}")
        else:
            logger.info(f"Watermark image not found at {watermark_path}, skipping.")

        output_dir = os.path.join(settings.MEDIA_ROOT, 'rendered_videos')
        os.makedirs(output_dir, exist_ok=True)
        output_filename = f"episode_{episode_id}.mp4"
        output_path = os.path.join(output_dir, output_filename)

        logger.info(f"Writing final video to {output_path}")
        final_video.write_videofile(
            str(output_path), codec="libx264", audio_codec="aac", temp_audiofile='temp-audio.m4a',
            remove_temp=True, threads=os.cpu_count() or 2, fps=24,
            preset="fast",      # OPTIMIZATION: Use a faster preset for encoding. Options: 'ultrafast', 'superfast', 'veryfast', 'faster', 'fast'.
            bitrate="5000k"     # OPTIMIZATION: Set a target bitrate for quality/size balance in 1080p video.
        )

        final_video_url = f"/media/rendered_videos/{output_filename}"
        episode.rendered_video_url = final_video_url
        episode.status = Episode.Status.COMPLETED
        episode.progress_step = "COMPLETED"
        episode.save()
        logger.info(f"Successfully rendered video for Episode {episode.id}. URL: {final_video_url}")
        return episode_id
    finally:
        # --- CRITICAL: Resource Cleanup ---
        logger.debug("Closing all MoviePy clips...")
        if final_video:
            try:
                final_video.close()
            except Exception as e:
                logger.warning(f"Error closing final_video clip: {e}")
        for clip in video_segments + audio_clips:
            try:
                clip.close()
            except Exception as e:
                logger.warning(f"Error closing a media clip: {e}")
        logger.debug("Finished closing clips.")