from rest_framework import serializers
from .models import Episode, Shot, ContextCard, MediaAsset

class ContextCardSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContextCard
        fields = ['id', 'title', 'body_text', 'display_start', 'display_end']

class ShotSerializer(serializers.ModelSerializer):
    context_card = ContextCardSerializer(read_only=True, required=False)
    audio_url = serializers.SerializerMethodField()
    matched_media_asset_url = serializers.SerializerMethodField()

    class Meta:
        model = Shot
        fields = [
            'id', 'sequence_order', 'type', 'tone',
            'narrator_script', 'subtitle_text', 
            'audio_url', 'audio_duration_sec', 'word_timestamps',
            'location_key', 'media_asset_url', 'context_card',
            'matched_media_asset_url'
        ]

    def get_audio_url(self, obj):
        request = self.context.get('request')
        if obj.audio_url and request:
            return request.build_absolute_uri(obj.audio_url)
        return obj.audio_url

    def get_matched_media_asset_url(self, obj):
        request = self.context.get('request')
        if obj.matched_media_asset and obj.matched_media_asset.image_file and request:
            return request.build_absolute_uri(obj.matched_media_asset.image_file.url)
        return None

class EpisodeSerializer(serializers.ModelSerializer):
    shots = ShotSerializer(many=True, read_only=True)

    class Meta:
        model = Episode
        fields = [
            'id', 'title', 'raw_script_fr', 'source_language', 'status', 'progress_step',
            'caption', 'visibility',
            'background_score', 'rendered_video_url',
            'created_at', 'shots'
        ]
        read_only_fields = ('source_language', 'status', 'progress_step', 'caption', 'rendered_video_url', 'shots')
