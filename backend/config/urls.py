from django.contrib import admin
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from django.conf import settings
from django.conf.urls.static import static
from core.views import EpisodeViewSet, MusicTrackListView

router = DefaultRouter()
router.register(r'episodes', EpisodeViewSet, basename='episode')

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include(router.urls)),
    path('api/music-tracks/', MusicTrackListView.as_view(), name='music-tracks'),
]

# Serve media files during development
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
