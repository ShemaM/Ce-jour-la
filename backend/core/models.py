import uuid
from django.db import models

class Episode(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        PROCESSING_AI = 'PROCESSING_AI', 'Processing AI'
        READY_FOR_REVIEW = 'READY_FOR_REVIEW', 'Ready for Review'
        RENDERING = 'RENDERING_VIDEO', 'Rendering Video'
        COMPLETED = 'COMPLETED', 'Completed'
        FAILED = 'FAILED', 'Failed'

    class Visibility(models.TextChoices):
        PRIVATE = 'PRIVATE', 'Private'
        FRIENDS = 'FRIENDS', 'Friends only'
        PUBLIC = 'PUBLIC', 'Public'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    title = models.CharField(max_length=255)
    raw_script_fr = models.TextField()
    source_language = models.CharField(max_length=2, choices=[('EN', 'English'), ('FR', 'French')], null=True, blank=True)
    progress_step = models.CharField(max_length=50, blank=True, null=True) # e.g., "reading_story", "matching_photos"
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    # For TikTok export
    caption = models.TextField(blank=True)
    visibility = models.CharField(max_length=20, choices=Visibility.choices, default=Visibility.PRIVATE)
    background_score = models.CharField(max_length=255, null=True, blank=True)
    rendered_video_url = models.URLField(max_length=500, null=True, blank=True)

    def __str__(self):
        return self.title


class MediaAsset(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    episode = models.ForeignKey(Episode, on_delete=models.CASCADE, related_name='media_assets')
    image_file = models.ImageField(upload_to='images/')
    label = models.CharField(max_length=255)

    def __str__(self):
        return f"{self.label} for {self.episode.title}"


class Shot(models.Model):
    class ShotType(models.TextChoices):
        MAP = 'MAP', 'Map'
        ARCHIVAL = 'ARCHIVAL_MEDIA', 'Archival Media'
        TEXT = 'TEXT_CARD', 'Text Card'

    class ShotTone(models.TextChoices):
        TENSE = 'TENSE', 'Tense'
        CHAOTIC = 'CHAOTIC', 'Chaotic'
        SOMBRE = 'SOMBRE', 'Sombre'
        RELIEF = 'RELIEF', 'Relief'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    episode = models.ForeignKey(Episode, on_delete=models.CASCADE, related_name='shots')
    sequence_order = models.IntegerField()
    
    # Cinematic Properties
    type = models.CharField(max_length=20, choices=ShotType.choices, default=ShotType.TEXT)
    tone = models.CharField(max_length=20, choices=ShotTone.choices, default=ShotTone.SOMBRE)
    
    # Transcripts & Translations
    narrator_script = models.TextField()
    subtitle_text = models.TextField()
    
    # Audio Properties
    audio_url = models.URLField(max_length=500, null=True, blank=True)
    audio_duration_sec = models.FloatField(null=True, blank=True)
    word_timestamps = models.JSONField(null=True, blank=True)  # Whisper JSON payload
    
    # Visual Mapping
    location_key = models.CharField(max_length=100, null=True, blank=True)  # e.g., "uvira"
    matched_media_asset = models.ForeignKey(MediaAsset, on_delete=models.SET_NULL, null=True, blank=True, related_name='shots')
    media_asset_url = models.URLField(max_length=500, null=True, blank=True)

    class Meta:
        ordering = ['sequence_order']

    def __str__(self):
        return f"{self.episode.title} - Shot {self.sequence_order}"


class ContextCard(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    shot = models.OneToOneField(Shot, on_delete=models.CASCADE, related_name='context_card')
    title = models.CharField(max_length=100)  # e.g., "TELECEL"
    body_text = models.TextField()
    display_start = models.FloatField()  # Timestamp in seconds to show
    display_end = models.FloatField()    # Timestamp in seconds to hide

    def __str__(self):
        return f"Context: {self.title} on Shot {self.shot.sequence_order}"
