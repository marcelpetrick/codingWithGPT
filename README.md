# codingWithGPT

[![Kolibri Q3 checks](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/kolibri-q3.yml/badge.svg?branch=master)](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/kolibri-q3.yml)
[![Recreate 101 checks](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/recreate-101.yml/badge.svg?branch=master)](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/recreate-101.yml)
[![rstop checks](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/rstop.yml/badge.svg?branch=master)](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/rstop.yml)
[![Magnitude vs Ollama checks](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/magnitude-versus-ollama.yml/badge.svg?branch=master)](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/magnitude-versus-ollama.yml)
[![Reply Desk checks](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/linkedin-reply-desk.yml/badge.svg?branch=master)](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/linkedin-reply-desk.yml)
[![License GPLv3 or later](https://img.shields.io/badge/license-GPLv3%2B-blue.svg)](LICENSE)

This repository serves as an incubator and playground to explore how quickly I can develop larger applications using the assistance of AI.  
The majority of the ideas here originate from my seemingly endless bucket list of things I’ve always wanted to create or improve.  
Once a package becomes functional and ready for announcement, it is moved into its own dedicated repository.

**Author: Marcel Petrick <mail@marcelpetrick.it>**

**License: GPLv3 or later. See `LICENSE`.**

**Note: project is generated with AI.**

See the [maintenance report](docs/MAINTENANCE.md) for dependency and security checks.

## Projects

Each directory is an independent project with its own README. The table has 171 entries.

| Directory | Content |
|---|---|
| [20261017_comparisonReviewSkills](20261017_comparisonReviewSkills/README.md) | Compares two AI code-review skills on cost, real findings and false findings |
| [20261022_manjaroLinuxUpdateFrequency](20261022_manjaroLinuxUpdateFrequency/README.md) | Measures Manjaro stable update rhythm and package lag behind Arch |
| [20261109_recreate101ImageGenerations](20261109_recreate101ImageGenerations/README.md) | Feeds an image through 100 AI recreations and measures the drift |
| [20261120_cleanDisk](20261120_cleanDisk/README.md) | Report on how about 57 GB of disk space was freed in local repos |
| [20261126_MR_reviewFeedbackEvaluation](20261126_MR_reviewFeedbackEvaluation/README.md) | Analyses GitLab review threads with a local LLM and writes an HTML dashboard |
| [20261126_USB_Traffic_Light](20261126_USB_Traffic_Light/README.md) | Pointer to the moved Cleware USB traffic light project |
| [20261129_magnitudeVersusOllama](20261129_magnitudeVersusOllama/README.md) | Benchmarks Magnitude against Ollama for the same models on an 8 GB GPU |
| [20261208_ollamaRemoteModelRestore](20261208_ollamaRemoteModelRestore/README.md) | GitLab CI jobs that restore an Ollama model on a server only the runner can reach |
| [20261209_mutmut_exhaustion](20261209_mutmut_exhaustion/README.md) | Analysis of a desktop session loss during parallel mutmut runs |
| [20261209_Rust_Qwen4_test](20261209_Rust_Qwen4_test/README.md) | btop-like terminal system monitor in Rust (rstop) |
| [20261221_discover_paperFoldingGuide](20261221_discover_paperFoldingGuide/README.md) | Research log that finds fanzines.app, a tool for foldable 8-page A4 zines |
| [agenticEngineeringWiki](agenticEngineeringWiki/README.md) | Wiki on a coding agent's managed settings, change requests and sandbox exceptions |
| [AgentsMdSurvey](AgentsMdSurvey/README.md) | Surveys agent instruction files across repositories and derives a house standard |
| [AgentWhileTrue](AgentWhileTrue/README.md) | Pointer to the standalone AgentWhileTrue repository |
| [anAgentTriggersAgenticWorkflows](anAgentTriggersAgenticWorkflows/README.md) | Watcher that sends queued Git repo URLs to a headless agent CLI for code review |
| [analyzeGPX](analyzeGPX/README.md) | Computes the length of a GPX track |
| [annualProgress](annualProgress/README.md) | Prints how much of the year has passed, in percent |
| [annualProgressv2](annualProgressv2/README.md) | Prints how much of the current year has passed, as a whole percent |
| [AnswerGeist](AnswerGeist/README.md) | Prototype that captures camera pictures of a second screen |
| [audioStoryTeller](audioStoryTeller/README.md) | Placeholder without code |
| [AWS_cloud_practicioner_certification_exam_helper](AWS_cloud_practicioner_certification_exam_helper/README.md) | Flask quiz to practice for the AWS Cloud Practitioner exam |
| [azureDevOpsTools](azureDevOpsTools/README.md) | Exports tagged Azure DevOps work items to text files and a timeline chart |
| [boldemort_markdownToUnicodeConverter](boldemort_markdownToUnicodeConverter/README.md) | Converts inline Markdown styling to Unicode-styled characters |
| [bonsaiTestrun](bonsaiTestrun/README.md) | Local llama.cpp server scripts for the 1-bit Bonsai 27B model on an 8 GB GPU |
| [calendaringSlideDeckTestrun](calendaringSlideDeckTestrun/README.md) | Builds a six-slide LinkedIn carousel PDF about calendar habits for software teams |
| [canvas](canvas/README.md) | Browser drawing page that posts the picture as PNG to a backend |
| [cardGameTest](cardGameTest/README.md) | Browser card deck experiment with draw and flip |
| [catDetector_yolo](catDetector_yolo/README.md) | Detects a cat in animation frames with YOLOv5 |
| [certificateGenerator](certificateGenerator/README.md) | Creates one A4 PDF certificate per recipient from an INI file |
| [checkForMissingCopyright](checkForMissingCopyright/README.md) | Lists .cpp and .h files without a copyright line |
| [churnVersusComplexity](churnVersusComplexity/README.md) | Plots file change frequency against a heuristic complexity score for a Git repository |
| [clangFormatInvoke](clangFormatInvoke/README.md) | Runs clang-format in parallel over a C/C++ source tree |
| [claudeCodeInit](claudeCodeInit/README.md) | Evidence review: does a /init-generated CLAUDE.md help coding agents? |
| [cmakeFetchContentVersusGitSubmodule](cmakeFetchContentVersusGitSubmodule/README.md) | Minimal LVGL demo that uses CMake FetchContent instead of a Git submodule |
| [cmakeFlags](cmakeFlags/README.md) | Demo of CMake build flags: one C11 source tree, three build flavors |
| [codeOxygenator](codeOxygenator/README.md) | Adds Doxygen comments to source files through the OpenAI API |
| [codex_and_claude_code_mini_trigger](codex_and_claude_code_mini_trigger/README.md) | Sends a tiny 1+1 request to coding CLIs to check response, time and token use |
| [codex_cli_account_switcher](codex_cli_account_switcher/README.md) | Decision brief on continuing Codex work after a usage limit; no code |
| [colorPatternGenerator](colorPatternGenerator/README.md) | Draws red and gray color steps into a 960x768 PNG |
| [convertTextfileForLLama2Input](convertTextfileForLLama2Input/README.md) | Appends a line-continuation backslash to each line of a text file |
| [convertToPng](convertToPng/README.md) | Collects images as PNG files and combines PNG files into one PDF |
| [copyrightChecker](copyrightChecker/README.md) | Adds a copyright header to C++ files that lack the company line |
| [copyrightFixer](copyrightFixer/README.md) | Changes the copyright year from 2023 to 2024 across a source tree |
| [cppNullptrDeref](cppNullptrDeref/README.md) | C++ null pointer bug that Cppcheck detects |
| [CRaST](CRaST/README.md) | Downloads a file repeatedly and prints the internet download speed |
| [credentialSafetyUsabilityMatrix](credentialSafetyUsabilityMatrix/README.md) | Charts usability against safety for five ways to store credentials |
| [cutePrinter](cutePrinter/README.md) | PyQt5 window that turns typed text into a QR code and prints it |
| [dateConverter](dateConverter/README.md) | Tkinter window that converts US dates to German dates |
| [dependabotWarningsAndHintFixing](dependabotWarningsAndHintFixing/README.md) | Records how this repository's Dependabot alerts were fixed |
| [dependencyUpdates20261103](dependencyUpdates20261103/README.md) | Record of a dependency update task across several GitHub repositories |
| [diaryCutter](diaryCutter/README.md) | Splits a Markdown diary into dated entries |
| [dilateErode](dilateErode/README.md) | OpenCV erosion and dilation experiment on a text picture |
| [dirTreeInPython](dirTreeInPython/README.md) | Scans a directory and draws an interactive disk-usage treemap |
| [docs](docs/README.md) | Index of maintenance, security and machine reports |
| [drumKitDemo](drumKitDemo/README.md) | Virtual drum kit in one HTML file with record and playback |
| [evalutionTask_genAi](evalutionTask_genAi/README.md) | Cleans an exhibitor list and records AI-researched employer verdicts per company |
| [faceRecognitionForFolder](faceRecognitionForFolder/README.md) | Copies photos that show your face from a folder into an output folder |
| [fanzines-fork](fanzines-fork/README.md) | Local fork of a browser editor for foldable 8-page zines on one A4 sheet |
| [fileprinter](fileprinter/README.md) | Prints paths and contents of Qt/C++ source files in a directory tree |
| [fixMarkdownLineEnding](fixMarkdownLineEnding/README.md) | Adds two trailing spaces to each Markdown line to force line breaks |
| [geoLocViz](geoLocViz/README.md) | Plots place names from a text file on a 2D map |
| [gitAnimationImrprovement](gitAnimationImrprovement/README.md) | Turns a farm logo clip into a looping GIF with a walking sheep and blooming flowers |
| [githubYearlyOutputScraper](githubYearlyOutputScraper/README.md) | Screenshots yearly GitHub contribution graphs and combines them into a GIF |
| [Gitlab_ActivitySummary](Gitlab_ActivitySummary/README.md) | Exports a GitLab user's activity in daily UTC blocks for later summaries |
| [Gitlab_Burndown](Gitlab_Burndown/README.md) | Draws a PNG burndown chart for a GitLab milestone from issue time tracking |
| [Gitlab_JobOverview](Gitlab_JobOverview/README.md) | Lists running and pending GitLab CI jobs across accessible projects |
| [GitLab_MR_comment_resolver](GitLab_MR_comment_resolver/README.md) | Resolves or reopens all resolvable threads on a GitLab merge request |
| [gitLogCleaner](gitLogCleaner/README.md) | Shortens git log lines to commit subjects, optionally with ticket numbers |
| [gitMailmapConsolidator](gitMailmapConsolidator/README.md) | Proposes .mailmap entries from git shortlog name variants |
| [gitStatsOverTime](gitStatsOverTime/README.md) | Counts Git commits per day or month and shows them as text or bars |
| [gitTagTree](gitTagTree/README.md) | Prints a Mermaid graph of version tags per local branch |
| [GpuUnlock](GpuUnlock/README.md) | Review of a third-party GPU unlock project for a laptop GPU |
| [hackermanGui](hackermanGui/README.md) | PyQt5 window that sends prompts to an OpenAI model and shows Markdown answers |
| [hexactlyDifferent](hexactlyDifferent/README.md) | Compares two Intel HEX firmware files by memory address, not by text line |
| [hexFileCompare](hexFileCompare/README.md) | Qt program that compares two files as text and as binary |
| [html_sidebar](html_sidebar/README.md) | Page layout demo with a sidebar that switches content panes |
| [htmlFilePickerLineEditTest](htmlFilePickerLineEditTest/README.md) | Test page: a file picker fills an editable text field with the file name |
| [htmlServerInCpp](htmlServerInCpp/README.md) | Pointer to the relocated C++ HTML server project |
| [httpRequestSenderAndReceiverTest](httpRequestSenderAndReceiverTest/README.md) | Uploads images to a Flask receiver that answers TRUE or FALSE, optionally for cats |
| [icecreamPriceMapping](icecreamPriceMapping/README.md) | Maps ice cream prices in Bavaria as a heatmap |
| [islandCounter](islandCounter/README.md) | Counts islands in a text map of land and water |
| [jpg2printablePDF](jpg2printablePDF/README.md) | Slices a tall image into overlapping A4 pages in one PDF |
| [kug_checker](kug_checker/README.md) | Checks an Excel KUG time sheet and prints the problems it finds |
| [labyrinthMaker](labyrinthMaker/README.md) | Generates a random maze as PNG and tries to solve it with mazelib |
| [langchain_summarizer](langchain_summarizer/README.md) | Unfinished LangChain summarizer that only loads a text file |
| [licenseDistributionCheckBasedOnManifest](licenseDistributionCheckBasedOnManifest/README.md) | Summarizes license usage from a Yocto license manifest |
| [linkedin_API_test](linkedin_API_test/README.md) | Logs in to LinkedIn and prints newsfeed post URNs |
| [linkedinLearningEvaluator](linkedinLearningEvaluator/README.md) | Adds up course run times from a LinkedIn Learning history |
| [linkedinMessagingAutomation](linkedinMessagingAutomation/README.md) | Planned local desk that drafts LinkedIn replies by rules and never sends |
| [linkedinMessagingReplyApp](linkedinMessagingReplyApp/README.md) | Desktop app that reads a LinkedIn chat by OCR and drafts a reply with a local LLM |
| [llm_swebench_benchmark](llm_swebench_benchmark/README.md) | Measures how many SWE-bench Lite issues a local Ollama model can fix |
| [localOllamaAndClaudeDmoSetup](localOllamaAndClaudeDmoSetup/README.md) | Notes on two workstation fixes: Ollama crash loop and nvidia-smi in a sandbox |
| [logHandler](logHandler/README.md) | Writes piped program output into size-limited, rotated log files |
| [markdownDayGenerator](markdownDayGenerator/README.md) | Prints a month's dates as reversed markdown bullets |
| [mathRaceGame](mathRaceGame/README.md) | Browser math race game for first graders |
| [meeting_recording_to_ppt](meeting_recording_to_ppt/README.md) | Extracts unique slides as PNG, plus an optional transcript, from a Zoom recording |
| [meetupActivityGenerator](meetupActivityGenerator/README.md) | Draws a bar chart of visited meetups per month from dated folder names |
| [memeAgenticEngineeringVideo](memeAgenticEngineeringVideo/README.md) | Renders parody subtitles onto an El Risitas interview about agentic coding |
| [microSDBenchmark](microSDBenchmark/README.md) | Benchmarks microSD card speed and latency on Linux and records results |
| [minimalLvglProject](minimalLvglProject/README.md) | Minimal LVGL v9 desktop demo with SDL2 on Linux |
| [mostSimpleTimeTracker](mostSimpleTimeTracker/README.md) | PyQt5 window that logs time per task each second and shows daily totals |
| [motherOfAllGits](motherOfAllGits/README.md) | Clones all public repositories of a GitHub user into one folder |
| [motherOfAllGitsV2](motherOfAllGitsV2/README.md) | Clones or updates all your GitHub repositories, including private ones |
| [office365CalenderRequestTest](office365CalenderRequestTest/README.md) | Paused test of Office 365 calendar access with the `O365` library |
| [ollama_northmini_jumpNRun](ollama_northmini_jumpNRun/README.md) | Browser platformer prototype in plain JavaScript on a canvas |
| [ollamaClaude_ImageProcessing](ollamaClaude_ImageProcessing/README.md) | Benchmarks Qwen3-VL 32B for OCR and image description, with a shell command |
| [ollamaClaudeCode_v0](ollamaClaudeCode_v0/README.md) | First benchmark of local Ollama models as the backend for Claude Code |
| [ollamaClaudeCode_v1](ollamaClaudeCode_v1/README.md) | Benchmarks local Ollama models as backends for Claude Code |
| [ollamaClaudeCode_v2](ollamaClaudeCode_v2/README.md) | Compares five local models as the backend for Claude Code on one Ollama server |
| [ollamaClaudeCode_v3_qwen3.8](ollamaClaudeCode_v3_qwen3.8/README.md) | Benchmarks Qwen3.8 and other local models as the backend for Claude Code |
| [ollamaClaudeCode_v4_tielCoder](ollamaClaudeCode_v4_tielCoder/README.md) | Benchmark harness and verdicts for local LLMs that drive Claude Code through Ollama |
| [ollamaClaudeCode_v5_kolibri_tests](ollamaClaudeCode_v5_kolibri_tests/README.md) | Tests Kolibri-1 Q3_K_S as a coding agent on a 40 GB Ollama server |
| [ollamaClaudeCode_v6_qwen3.8_27b_pi_adapted](ollamaClaudeCode_v6_qwen3.8_27b_pi_adapted/README.md) | Merges the pi LoRA into Qwen3.8-27B for Ollama and benchmarks the result |
| [ollamaClaudeCode_v7_qwen4_35b_a3b](ollamaClaudeCode_v7_qwen4_35b_a3b/README.md) | Benchmarks Qwen4-35B-A3B against Qwen3.6 and KAT for Claude Code |
| [ollamaClaudeCodeTest](ollamaClaudeCodeTest/README.md) | C11 demo of CMake options, a test project for Claude Code with a local model |
| [ollamaClaudeCodeTestRepeated](ollamaClaudeCodeTestRepeated/README.md) | C11 demo that turns CMake options into macros and visible program behavior |
| [ollamaImageGen](ollamaImageGen/README.md) | Makes PNG images from text prompts with Ollama or diffusers |
| [ollamaNemotron3.5LightningTest](ollamaNemotron3.5LightningTest/README.md) | Local model coding trial: a Qt6 Markdown to Unicode converter |
| [ollamaNemotron3.5LightningTest2](ollamaNemotron3.5LightningTest2/README.md) | Qt 6 app that converts Markdown to Unicode text while you type |
| [ollamaScanner](ollamaScanner/README.md) | Finds Ollama servers in a subnet |
| [ownCodeReview](ownCodeReview/README.md) | Reviews files from the last Git commit with a local Ollama model |
| [parsingExperiments](parsingExperiments/README.md) | Parses logged Python byte strings with JSON-like content into dictionaries |
| [pdfGenerator_ticketWorkflow](pdfGenerator_ticketWorkflow/README.md) | Draws German ticket workflow slides as a square-page PDF |
| [playwright_linkedin_request_withdrawal](playwright_linkedin_request_withdrawal/README.md) | Withdraws pending sent LinkedIn connection requests through the browser |
| [presentation_HowToHarnessAIToGrow10xDevelopers](presentation_HowToHarnessAIToGrow10xDevelopers/README.md) | Notes and slide outline for a talk on AI tools in software development |
| [pycallStubTest](pycallStubTest/README.md) | Stub showing a Bash script reading a Python yes/no result via exit code |
| [pythonBrowserTest](pythonBrowserTest/README.md) | Tests Python games in a web browser with Pyodide and pygbag |
| [pythonInterpreterCodeGolf](pythonInterpreterCodeGolf/README.md) | Python-subset interpreter in C, golfed down to 959 bytes |
| [qml_UIgeneration](qml_UIgeneration/README.md) | AI-generated QML window with a sidebar that switches between three views |
| [qTestSummer](qTestSummer/README.md) | Sums Qt Test Totals lines from a make check run into one total |
| [QtPrinterFinderExample](QtPrinterFinderExample/README.md) | Qt app that finds printers and prints a test page on Linux and Windows |
| [qwenImage2.1](qwenImage2.1/README.md) | Tests the Qwen-Image-2.1 image model on an 8 GB laptop GPU |
| [realtimeLocalVoiceTranscriberWithUI](realtimeLocalVoiceTranscriberWithUI/README.md) | Desktop app that turns microphone speech into text offline with Vosk |
| [recognizerGame](recognizerGame/README.md) | Pointer to the Recognizer browser game, which moved to its own repository |
| [recordingTranscriberTimestamped](recordingTranscriberTimestamped/README.md) | Turns a recording into a timestamped transcript and extracts slide images |
| [redBlackColorConversion](redBlackColorConversion/README.md) | Converts pictures to 960x768 PNGs in red, black and white |
| [releases20261105](releases20261105/README.md) | Record of publishing releases for nine repositories |
| [reportFilterDMO](reportFilterDMO/README.md) | Filters a pasted hours report by a ±8 hour delta |
| [repoSpellCheck](repoSpellCheck/README.md) | Clones a GitHub repo, runs codespell on it and reports changes |
| [rsthtech_RSH_A13_5_programmableUsbHub](rsthtech_RSH_A13_5_programmableUsbHub/README.md) | Switches USB hub port power; meant to blink an LED to a melody |
| [runTestContinuously](runTestContinuously/README.md) | Reruns a Qt Test executable until a run reports a failure |
| [SalesSlipScanner](SalesSlipScanner/README.md) | Reads totals from sales slip photos with an OpenAI vision model |
| [screenshotRenamer.png](screenshotRenamer.png/README.md) | Renames a directory's PNG files to img00.png onward, oldest first |
| [seasonalDecomposition](seasonalDecomposition/README.md) | Splits monthly data into trend, seasonal and residual parts and plots them |
| [shell_diskspeed_test](shell_diskspeed_test/README.md) | Measures disk write and read speed with dd or fio |
| [simpleDjangoTest](simpleDjangoTest/README.md) | Django store-and-read service with a looping client and a Python process watcher |
| [simpleGarminConnect](simpleGarminConnect/README.md) | Prints a Garmin Connect profile and this year's runs as JSON |
| [simpleImageViewer](simpleImageViewer/README.md) | PyQt5 viewer for the PNG files of the current directory |
| [snakeGameForKids](snakeGameForKids/README.md) | Pygame Snake variant for young children |
| [speech4excellence](speech4excellence/README.md) | Pointer to the speech4excellence repository, which now holds the project |
| [sqlite3dumper](sqlite3dumper/README.md) | Exports text columns from a SQLite database into a text file, without BLOBs |
| [sqlite_tools](sqlite_tools/README.md) | Exports image BLOBs and a table/column DOT graph from a SQLite database |
| [swearWordInAgenticSessions](swearWordInAgenticSessions/README.md) | Local swear-word statistics from Claude Code and Codex prompt histories |
| [systemCleaner](systemCleaner/README.md) | Manjaro/Arch script that frees space, upgrades the system and cleans up |
| [tempfileExample](tempfileExample/README.md) | Shows a private temporary directory and file with Python tempfile |
| [tipkickHelper](tipkickHelper/README.md) | Research notes and picks for a World Cup 2026 prediction pool |
| [tokenUsage](tokenUsage/README.md) | Charts of local Claude Code and Codex token usage per month and year |
| [tokenUsage2](tokenUsage2/README.md) | Pointer to the tokenUsage2 token usage dashboard repository |
| [transcriptFixer](transcriptFixer/README.md) | Removes timestamp lines from a video transcript and wraps the text |
| [translationMergerForTsFiles](translationMergerForTsFiles/README.md) | Fills unfinished Qt .ts translations from another .ts file |
| [treemapVisualisation](treemapVisualisation/README.md) | Draws monthly expenses as a coloured treemap with matplotlib and squarify |
| [udpBowlingSimulator](udpBowlingSimulator/README.md) | Interactive UDP sender of bowling scores to test a Qt6 scoreboard |
| [venvRemover](venvRemover/README.md) | zsh script that lists and deletes .venv directories below a path |
| [versionIncrementer](versionIncrementer/README.md) | Bumps the patch version in a QMake file, based on the version on another git branch |
| [videoTranscriptionLocally](videoTranscriptionLocally/README.md) | Transcribes a video file locally with ffmpeg and Whisper |
| [webmAndMp4ToMp3](webmAndMp4ToMp3/README.md) | Batch-converts webm, m4a, m4b and mp4 audio to tagged MP3 files |
| [webpToGif](webpToGif/README.md) | Splits an animated WebP file into static GIF frames |
| [whatDoesTheOllamaInstallScriptActuallyDo](whatDoesTheOllamaInstallScriptActuallyDo/README.md) | Web page that explains the Ollama install script line by line |
| [worklogConcatenator](worklogConcatenator/README.md) | Merges all Markdown files of a directory into one file, sorted by name descending |
| [youtubePlayer](youtubePlayer/README.md) | PyQt5 player that downloads and plays the first YouTube hit for a song title |
| [yt_summarizer](yt_summarizer/README.md) | Transcribes a YouTube video and writes a bullet-point summary with OpenAI |

![Picture of a brain](brain.png)
