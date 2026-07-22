from django.contrib import admin
from .models import Episode, Shot, ContextCard, MediaAsset

@admin.register(Episode)
class EpisodeAdmin(admin.ModelAdmin):
    list_display = ('title', 'status', 'source_language', 'created_at')
    list_filter = ('status', 'source_language')
    search_fields = ('title', 'raw_script')

@admin.register(Shot)
class ShotAdmin(admin.ModelAdmin):
    list_display = ('episode', 'sequence_order', 'type', 'tone', 'location_key')
    list_filter = ('type', 'tone', 'episode')
    search_fields = ('narrator_script', 'subtitle_text')

@admin.register(ContextCard)
class ContextCardAdmin(admin.ModelAdmin):
    list_display = ('title', 'shot', 'display_start', 'display_end')
    search_fields = ('title', 'body_text')

@admin.register(MediaAsset)
class MediaAssetAdmin(admin.ModelAdmin):
    list_display = ('label', 'episode')
    search_fields = ('label',)
    list_filter = ('episode',)
