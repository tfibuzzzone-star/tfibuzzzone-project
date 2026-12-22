# TFIBuzzZone: Mandatory article image relevance policy

Status: REQUIRED for all news articles, reviews and features.

## Strict rule
The featured poster or hero image MUST directly and verifiably relate to the precise film, song, release, announcement or event in the article. Showing the same celebrity in an unrelated setting does not meet this requirement.

## Image selection priority
1. Verified official artwork or still for the exact named film, song or event, with appropriate permission or lawful use.
2. Verified image directly from the event or production being reported, with appropriate usage rights.
3. If none is available, use a clearly labeled, branded text-only placeholder or no image. Never substitute an unrelated photograph.

## Mandatory prepublication gate
- Verify the exact article headline, film/song title, people, announcement and context.
- Examine the image's visual subject and source; filenames, tags and semantic similarity alone are insufficient.
- Verify direct contextual match, provenance, usage rights, accurate credit, and alt text.
- If uncertain or mismatched, mark IMAGE_REVIEW_REQUIRED and prevent publication of that image until editorial approval.
- Automated image suggestions cannot bypass manual review for uncertain results.

## Explicitly prohibited
- Old award-ceremony photography for a new song release.
- Generic celebrity portraits as substitutes for specific production artwork.
- Artwork from another film or song, unrelated publicity stills, or fabricated promotional art.
- Images chosen for aesthetic value without story relevance.

## Specific defect on 4 Dec 2026
The article “Thaman S and Adviteeya Vojjala sing ‘King of Chaos’ for Balakrishna’s Dada” shows Balakrishna receiving an award in a separate ceremonial context. This photograph is not directly related to the reported song. Replace only with verified and appropriately licensed artwork for Dada / King of Chaos, or omit/use a clearly identified branded text-only placeholder.

## Implementation acceptance criteria
- Every manual and automated publishing path uses the same relevance check.
- A failed/uncertain check never silently posts a mismatched image.
- Audit trail includes article ID, image ID, source, relevance rationale, reviewer and decision.
- Audit previously published articles, prioritizing the affected example.

This document defines an editorial policy. Actual automated enforcement requires a separate publishing-workflow change and must not be claimed until implemented and tested.
