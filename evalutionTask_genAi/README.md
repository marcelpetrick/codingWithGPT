# Embedded World exhibitor research

This project turns a copied list of German software exhibitors at embedded world 2026 into a table. An AI agent then researches each company as a possible employer and gives a "hiring fit" verdict.

The saved table has 132 vendors: 38 "Yes", 90 "Maybe" and 4 "No". The reports are AI web research and are not verified. Check the facts before you use them.

## Files

| File | Content |
| --- | --- |
| [Embeddedworld_exhibitors_sw_germany_2026.md](Embeddedworld_exhibitors_sw_germany_2026.md) | Raw exhibitor list (input) |
| [clean_embeddedworld_data.py](clean_embeddedworld_data.py) | Parses, merges and sorts the list |
| [cleaned_data.md](cleaned_data.md) | Generated table with a "Hiring Fit" column |
| [task.md](task.md), [companyResearcherPrompt.md](companyResearcherPrompt.md) | Instructions for the research agent |
| `output/` | One report per company, for example [Slint](output/Slint.md) |
| [filtered_defense_growth_companies.md](filtered_defense_growth_companies.md) | Shortlist: more than 500 people, defense or growth relevance |
| [resume.md](resume.md) | Command to resume the agent session, only on the original machine |

## Usage

You need Python 3. The script uses only the standard library.

1. Go into this directory. The default paths are relative to the current directory.
2. Build the table:

   ```sh
   python3 clean_embeddedworld_data.py
   ```

To use other files, give the input path and `-o`:

```sh
python3 clean_embeddedworld_data.py Embeddedworld_exhibitors_sw_germany_2026.md -o cleaned_data.md
```

The script overwrites the output file. It reads each verdict from the `**Hiring fit:**` line in `output/<vendor>.md`. It replaces characters such as `/` in the vendor name with `_`.

- A missing report gives `Pending`.
- A report without that line gives `Needs review`.

No script does the research step. Give [task.md](task.md) to an AI agent with web access. Then run the script again to update the table.

## Known limits

- The parser knows only one country, `Germany` (`COUNTRIES`).
- The organization types and the page noise lines are fixed lists of exact strings in the script.
