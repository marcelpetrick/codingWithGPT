# Ticket workflow slides generator

A Python script that draws ten square slides (1080×1080) as a PDF. The slides explain a team ticket workflow in German: ticket content, estimates, milestones, merge requests and closing rules.

## Usage

Requirements: Python 3 and `reportlab>=3.6.12`.

1. Install the dependency:
   ```sh
   pip install -r requirements.txt
   ```
2. In `main.py`, set `OUTPUT_PATH` to a path on your machine. The default is `/mnt/data/ticket_workflow_slides_v2.pdf`.
3. Run the script:
   ```sh
   python3 main.py
   ```

The script has no command-line arguments. To change the content or the look, edit these items in `main.py`:

| Item | Content |
| --- | --- |
| `slides` | Title and bullet points of each slide |
| `PINK`, `VIOLET`, `NEON_GREEN` | Background colours |
| `try_register_funny_font()` | Font search order: Comic Sans, Comic Neue, Chilanka, DejaVu Sans, then Helvetica |

## Committed PDFs

| File | Content |
| --- | --- |
| [ticket_workflow_slides_v4.pdf](ticket_workflow_slides_v4.pdf) | Ten slides with stars, dots and zigzag lines |
| [gpt_output_ticket_workflow_slides.pdf](gpt_output_ticket_workflow_slides.pdf) | Ten slides with a label and circle decoration |
| [ticket_workflow_slides_v2.pdf](ticket_workflow_slides_v2.pdf) | Two slides only |

## Known limits

- The current `main.py` does not draw the decorations in these PDFs, and it draws ten slides. The committed PDFs do not show its exact output.
- The page number footer has the total `10` fixed in the code.
- The title and bullet text use the same font weight.
