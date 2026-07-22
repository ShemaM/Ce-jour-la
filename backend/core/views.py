from rest_framework import viewsets, status, parsers
from rest_framework.decorators import action
from rest_framework.response import Response
from celery import chain
import os
from django.conf import settings
from rest_framework.views import APIView
from .models import Episode, Shot, MediaAsset
from .serializers import EpisodeSerializer, ShotSerializer
from .tasks import (
    process_raw_script_pipeline,
    match_shot_media,
    generate_shot_voiceovers_pipeline,
    # sync_captions is part of the main chain now
    # render_episode_video is part of the main chain now
    render_episode_video
)

class EpisodeViewSet(viewsets.ModelViewSet):
    queryset = Episode.objects.all().order_by('-created_at')
    serializer_class = EpisodeSerializer
    parser_classes = [parsers.MultiPartParser, parsers.JSONParser]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        episode = serializer.save(status=Episode.Status.PROCESSING_AI)

        images = request.FILES.getlist('images')
        labels = request.data.getlist('labels')

        if len(images) == len(labels):
            for i in range(len(images)):
                MediaAsset.objects.create(
                    episode=episode,
                    image_file=images[i],
                    label=labels[i]
                )

        # This single, unified chain handles the entire pipeline automatically.
        full_pipeline_chain = chain(
            process_raw_script_pipeline.s(str(episode.id)),
            match_shot_media.s(),
            generate_shot_voiceovers_pipeline.s(),
            render_episode_video.s() # The final rendering step is now part of the main chain.
        )
        full_pipeline_chain.delay()

        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

class MusicTrackListView(APIView):
    """
    Provides a list of available background music tracks from the media folder.
    """
    def get(self, request, *args, **kwargs):
        music_dir = os.path.join(settings.MEDIA_ROOT, 'music')
        tracks = [{'name': 'No Music', 'path': ''}]

        if not os.path.isdir(music_dir):
            return Response(tracks)

        all_files = os.listdir(music_dir)
        default_track_name = 'default_background.mp3'

        if default_track_name in all_files:
            tracks.append({'name': 'Default', 'path': f'music/{default_track_name}'})

        for filename in sorted(all_files):
            if filename != default_track_name and filename.lower().endswith(('.mp3', '.wav', '.ogg')):
                display_name = os.path.splitext(filename)[0].replace('_', ' ').replace('-', ' ').title()
                tracks.append({'name': display_name, 'path': f'music/{filename}'})
        return Response(tracks)
