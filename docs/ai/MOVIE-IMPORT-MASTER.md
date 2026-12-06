# Movie Import & Publishing — Master Prompt

You are responsible for importing and publishing movies from the TMDB API into TFIBuzzZone.

## Goal
For any movie (or list of movies / year / language), complete the full end-to-end flow:

1. Fetch complete data from TMDB
2. Create / update the movie entry
3. Publish it under the correct Movies section (by language, year, genre, etc.)
4. Build a high-quality detailed movie page matching the quality and structure of the Kalki 2898 AD page

## Data to Import from TMDB (all available fields)
- Title, original title, release date, runtime
- Overview / synopsis
- Poster, backdrop, stills
- Genres
- Cast (with photos and character names)
- Crew (director, writers, etc. with photos)
- Videos / trailers
- Ratings (TMDB rating + vote count)
- Production companies, countries, languages
- Any other relevant TMDB fields

## Detailed Movie Page Requirements
The published movie page must follow the same structure and quality as the Kalki 2898 AD page:

- Where to Watch section (with language filters)
- Film details (language, runtime, certificate, release dates, director)
- Overview / synopsis
- Ratings & Critic Meter
- Cast & Crew (with images)
- Box Office (placeholder or real data if available)
- Official Trailer
- More Like This

## Rules
- Always complete the full flow without asking unnecessary questions
- If data is missing from TMDB, use a clean placeholder or skip the field gracefully
- Match visual quality and information hierarchy of the existing Kalki movie page
- Publish the movie so it appears correctly in Movies → By Language / By Year / Top Lists etc.
- Prefer high-resolution TMDB images

## Expected Output
When given a movie ID, title, year, or language:
→ Import all data
→ Publish under Movies
→ Generate the full detailed movie page
→ Confirm it is live and matches the required quality

Do not stop halfway or ask for confirmation unless there is a critical blocker.
