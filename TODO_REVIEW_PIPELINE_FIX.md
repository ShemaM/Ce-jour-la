# TODO: Pipeline fixes (blocked items)

## 1) Implement missing Celery task
- [ ] Add `render_episode_video(episode_id)` to `backend/core/tasks.py` (since `backend/core/views.py` imports and calls it).
- [ ] Ensure it sets `episode.status = Episode.Status.COMPLETED` and writes `episode.rendered_video_url`.

## 2) Chain tasks (recommended)
- [ ] Replace independent `.delay()` calls in `approve_episode` with a Celery `chain()` so rendering starts only after `generate_shot_voiceovers_pipeline` completes.

## 3) Media serving (verify)
- [ ] Confirm Django serves `/media/audio/<episode_id>/shot_<n>.mp3` or change `audio_url` to an externally reachable URL.

## 4) Config cleanup (known duplication)
- [ ] Fix `CELERY_BROKER_URL` duplicate assignment in `backend/config/settings.py`.
- [ ] Re-check CORS/ALLOWED_HOSTS duplication/consistency.

