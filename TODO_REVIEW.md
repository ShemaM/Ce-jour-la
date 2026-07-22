# Comprehensive Project Review (Frontend + Backend)

## 0) Scope / What I reviewed
- **Frontend**: Next.js (App Router), components under `frontend/src/app/`.
- **Backend**: Django + Django REST Framework (DRF), app under `backend/core/`.
- **Async processing**: Celery tasks in `backend/core/tasks.py`.
- **Config**: relevant parts of `backend/config/settings.py`.

Key files inspected:
- `backend/core/models.py`, `backend/core/serializers.py`, `backend/core/views.py`, `backend/core/tasks.py`
- `backend/config/urls.py`, `backend/config/settings.py`
- `frontend/src/app/page.tsx`, `frontend/src/app/EpisodeList.tsx`, `frontend/src/app/ShotCard.tsx`, `frontend/src/app/api.ts`, `frontend/src/app/NewEpisodeModal.tsx`, `frontend/src/app/ProcessingOverlay.tsx`, `frontend/src/app/CustomAudioPlayer.tsx`, `frontend/src/types.ts`

> Note: `search_files` failed earlier due to missing `ripgrep` binary in the environment, so this review relied on direct reads of the relevant project files.

---

## 1) What’s being built
### Product concept
A “Creator Workspace” for generating documentary-style video scripts from a **raw French testimony**.

### Frontend responsibilities
- Create a new **Episode** (title + raw French script).
- Poll backend for episode processing status.
- Display an **expandable timeline** of AI-generated **Shots**.
- For each Shot: show French narration chunk + English subtitles + shot type/tone + (optionally) audio playback.

### Backend responsibilities
- Persist Episodes and Shots in a relational database.
- Provide DRF endpoints to create/list/detail episodes.
- Run async pipelines (Celery) to:
  1. Segment + translate the raw French script into ordered shots.
  2. (Intended) Generate voiceovers per shot.
  3. (Intended) Render a final video.

---

## 2) What has been achieved
### Backend: implemented
#### Data models (`backend/core/models.py`)
- **Episode**
  - Status choices:
    - `DRAFT`
    - `PROCESSING_AI`
    - `READY_FOR_REVIEW`
    - `RENDERING_VIDEO`
    - `COMPLETED`
    - `FAILED`
  - Holds `raw_script_fr`, `background_score`, `rendered_video_url`.

- **Shot**
  - Ordered by `sequence_order`.
  - Cinematic classification:
    - `type` (MAP / ARCHIVAL_MEDIA / TEXT_CARD)
    - `tone` (TENSE / CHAOTIC / SOMBRE / RELIEF)
  - Content:
    - `narrator_script_fr`
    - `subtitle_en`
    - audio metadata: `audio_url`, `audio_duration_sec`, `word_timestamps`
  - Visual mapping:
    - `location_key`, `media_asset_url`

- **ContextCard** exists and has a serializer.

#### API (`backend/core/views.py`, `backend/config/urls.py`)
- DRF `EpisodeViewSet` registered as `/api/episodes/`.
- `POST /api/episodes/`:
  - Creates an episode.
  - Triggers Celery task `process_raw_script_pipeline.delay(episode.id)`.

#### Celery LLM pipeline: segmentation + translation (`backend/core/tasks.py`)
- `process_raw_script_pipeline`:
  - Updates episode status: `PROCESSING_AI` → `READY_FOR_REVIEW`.
  - Uses OpenAI structured parsing (Pydantic schema) to produce an array of shots:
    - `sequence_order`, `type`, `tone`, `narrator_script_fr`, `subtitle_en`, optional `location_key`.
  - Clears existing shots and recreates them.
  - Includes a **mock fallback** when `OPENAI_API_KEY` is missing so the app does not crash.

### Frontend: implemented
#### UI flow
- `NewEpisodeModal` collects:
  - `title`
  - `raw script FR`
  - calls `createEpisode()`.

- `page.tsx`:
  - loads existing episodes via `getEpisodes()`.
  - after creation, polls `pollEpisodeStatus()` and updates UI state.
  - shows a `ProcessingOverlay` while processing.

- `EpisodeList`:
  - supports expanding an episode to show its shots.

- `ShotCard`:
  - shows shot type/tone + word count + French narration + English subtitle.
  - plays audio if `shot.audio_url` exists.

---

## 3) Weaknesses and flaws
### A) Voiceover pipeline exists but isn’t integrated into the main flow
- `generate_shot_voiceovers_pipeline` is implemented in `backend/core/tasks.py`.
- However, **no code path shown triggers it** after `process_raw_script_pipeline` finishes.
- Therefore, end-to-end processing likely stops at `READY_FOR_REVIEW` (shots exist, but voice/audio may not).

### B) Episode status inconsistency (very likely a bug)
- The voice task sets:
  - `episode.status = "AUDIO_READY"`
- But `Episode.Status` choices do **not** include `AUDIO_READY`.
- Frontend `EpisodeStatus` enum likewise does not include `AUDIO_READY`.
- Impact:
  - status may be invalid at the model/database layer or break frontend overlay messaging/polling assumptions.

### C) Audio playback portability issues
- `ShotCard.tsx` constructs audio src as:
  - `http://127.0.0.1:8000${shot.audio_url}`
- Backend writes audio URLs as relative paths like:
  - `/media/audio/<episode_id>/shot_<n>.mp3`
- Issues:
  - breaks outside local dev
  - may fail if Django is not configured to serve `/media/` during development
  - breaks if backend runs on a different host/port.

### D) Celery configuration likely broken by overrides
- `backend/config/settings.py` defines Celery broker/backend twice:
  - first as `redis://localhost:6379/0`
  - later overwritten by `sqla+sqlite:///db.sqlite3`.
- Impact:
  - Celery workers may connect to unexpected broker/backends.

### E) CORS / ALLOWED_HOSTS config duplication
- `CORS_ALLOWED_ORIGINS` defined twice.
- `ALLOWED_HOSTS = []` is not safe even for many dev setups.
- Impact:
  - CORS failures or host header errors likely.

### F) Rendering + visual mapping are incomplete
- `Episode` includes rendering-related fields/statuses: `RENDERING_VIDEO`, `COMPLETED`, `rendered_video_url`.
- No reviewed pipeline/task actually sets these values or populates a final video.
- Visual mapping fields exist on `Shot` (`location_key`, `media_asset_url`) and `ContextCard` exists, but:
  - no tasks were observed populating them beyond the optional `location_key` from the LLM step.
  - UI does not currently render context cards or media assets.

---

## 4) What’s still missing (relative to the expected outcome)
### Must-have for end-to-end “create → audio → video”
1. **Task chaining**
   - After `process_raw_script_pipeline` completes successfully:
     - trigger `generate_shot_voiceovers_pipeline.delay(episode.id)`.

2. **Fix episode status lifecycle**
   - Replace `"AUDIO_READY"` with a valid `Episode.Status` value.
   - Optionally add new enum value(s) consistently across:
     - Django model enum
     - frontend `EpisodeStatus`
     - overlay messaging and polling.

3. **Implement rendering pipeline**
   - Add a Celery task (or chain group) that:
     - reads shots (scripts + audio)
     - assembles storyboard/video
     - sets `episode.status = RENDERING_VIDEO`
     - sets `episode.rendered_video_url`
     - sets `episode.status = COMPLETED`

### Must-have for robust audio delivery
4. **Correct media URL strategy**
   - Ensure Django serves `/media/` (during dev and/or via proper production setup).
   - Remove hardcoded `http://127.0.0.1:8000`.
   - Use either:
     - a backend-configured base URL
     - `NEXT_PUBLIC_API_BASE_URL` for frontend
     - or fully qualified URLs generated by backend.

### Visual/storytelling completeness
5. **Populate and use visual mapping / context cards**
   - Use `location_key` to select map/background assets.
   - Populate `media_asset_url` and `ContextCard` records.
   - Render them in the frontend (or remove unused fields until implemented).

---

## 5) Current end-to-end capability vs expected outcome
### What it can do right now (as wired)
- User can create an episode.
- Celery segmentation pipeline can run:
  - produces ordered shots with French narration chunks and English subtitles.
- Frontend can display the shots and polls until `READY_FOR_REVIEW`.

### What it cannot reliably do right now
- Automatic voice generation for each shot (because it is not chained).
- Consistent status transitions for audio.
- Final video rendering and completion (`RENDERING_VIDEO` → `COMPLETED`).
- Robust audio playback in non-local environments due to hardcoded host and unverified media serving.

---

## Appendix: Quick checklist of the most critical issues
- [ ] Chain `generate_shot_voiceovers_pipeline` after segmentation.
- [ ] Replace `AUDIO_READY` with a valid Django enum status.
- [ ] Remove `127.0.0.1:8000` hardcode in frontend audio URLs.
- [ ] Confirm `/media/` serving configuration in Django.
- [ ] Remove Celery/CORS duplicate settings overrides.
- [ ] Implement rendering pipeline to set `rendered_video_url` and `COMPLETED`.
- [ ] Decide how/where to populate and render context cards & visual assets.

