# LinkedIn Calendaring Carousel

Test-run carousel about calendaring for software teams: using calendars as visible boundaries for focus, collaboration, and stakeholder access. A Python script draws the six slides into one PDF for upload to LinkedIn.

<img src="dist/previews/slide-00.png" width="270" alt="Slide 1 of 6: title 'Most teams use calendars wrong', with three effects: interruptions, fragmented build time, slow decisions"> <img src="dist/previews/slide-01.png" width="270" alt="Slide 2 of 6: 'Protect build time', with a daily 09:00-11:00 focus block and a sentence to decline meetings">

## Output

- `dist/calendaring-linkedin-carousel.pdf` - upload this to LinkedIn as a document post.
- `dist/previews/` - PNG previews generated from the PDF.
- `linkedin-post.txt` - suggested post copy.

## Format Choice

LinkedIn supports document uploads including PDF, PPT/PPTX, DOC/DOCX, ODT, PPSX, and ODS. Documents can be up to 100 MB and 300 pages. For a swipeable carousel, PDF is the safest upload format.

This deck uses a 4:5 portrait layout at `1080 x 1350`, because it takes more vertical space in the mobile feed than square while staying within common LinkedIn carousel guidance.

## Regenerate

Requirements:

- Python 3 with `reportlab` (`pip install -r requirements.txt`)
- Noto Sans and Noto Serif fonts in `/usr/share/fonts/noto/`
- ImageMagick (`magick`) for the previews

Run these commands in this directory:

```bash
python3 scripts/build_deck.py
magick -density 144 dist/calendaring-linkedin-carousel.pdf -quality 90 dist/previews/slide-%02d.png
```

To change the slides, edit `SLIDES` in `scripts/build_deck.py`. The footer text is the `FOOTER` constant.

## Known limits

- The script does not read `content/slides.md`. That file is a separate text copy of the slides.
- The font paths are hard-coded. The script stops with an error message if a font file is not there.
- `dist/output.html` is a text-position dump of a deck with a different title. The build script does not create it.

## Sources Checked

- LinkedIn Help, "Media file types supported on LinkedIn": https://www.linkedin.com/help/linkedin/answer/a564109/media-file-types-supported-on-linkedin
- CarouselMaker, "LinkedIn Carousel Size & Dimensions Guide (2026)": https://carouselmaker.co/en/blog/linkedin-carousel-size-dimensions-guide
