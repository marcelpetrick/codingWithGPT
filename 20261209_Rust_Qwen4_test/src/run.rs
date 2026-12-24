// Command line, terminal setup, the event loop, and --selftest.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

use std::collections::VecDeque;
use std::fmt::Write as _;
use std::io::{IsTerminal, Write};
use std::time::{Duration, Instant};

use anyhow::bail;
use clap::Parser;
use crossterm::event::{self, Event};

use crate::app::App;
use crate::config::Config;
use crate::format;
use crate::system::{RealSource, Source};

/// Command line options.
#[derive(Parser, Debug)]
#[command(
    name = "rstop",
    version,
    about = "btop-like system monitor for the terminal",
    author
)]
pub struct Cli {
    /// Print one system sample and exit; no terminal needed.
    #[arg(long)]
    pub selftest: bool,
    /// Path to the config file (default: the XDG config directory).
    #[arg(long, value_name = "PATH")]
    pub config: Option<std::path::PathBuf>,
}

/// Where the event loop takes its events. Tests inject a script.
pub trait EventSource {
    /// The next event, or None after `timeout` with no event.
    fn next(&mut self, timeout: Duration) -> Option<Event>;
}

/// The real event source: crossterm.
#[derive(Debug, Default)]
pub struct CrosstermEvents;

impl EventSource for CrosstermEvents {
    fn next(&mut self, timeout: Duration) -> Option<Event> {
        match event::poll(timeout) {
            Ok(true) => event::read().ok(),
            _ => None,
        }
    }
}

/// A scripted event source for tests.
#[derive(Debug, Default)]
pub struct ScriptEvents {
    /// Events handed out in order; None afterwards.
    pub queue: VecDeque<Event>,
}

impl EventSource for ScriptEvents {
    fn next(&mut self, _timeout: Duration) -> Option<Event> {
        self.queue.pop_front()
    }
}

/// Run the app until the owner quits, using the process arguments.
pub fn run() -> anyhow::Result<()> {
    run_with(std::env::args_os())
}

/// Run the app with given arguments; tests pass their own list.
pub fn run_with(
    args: impl IntoIterator<Item = impl Into<std::ffi::OsString>>,
) -> anyhow::Result<()> {
    let cli = Cli::parse_from(args.into_iter().map(Into::into));
    if cli.selftest {
        return selftest();
    }
    let config = Config::load(cli.config.as_deref())?;
    if !std::io::stdin().is_terminal() {
        bail!("rstop needs a terminal; use --selftest for a one-shot report");
    }
    // Open the data source before the terminal: if it fails, the terminal is
    // never put into raw mode and nothing needs restoring.
    let mut source = RealSource::new()?;
    let mut terminal = ratatui::try_init()?;
    let mut app = App::new(config);
    app.tz_offset_secs = crate::system::local_offset_secs();
    let result = loop_events(&mut terminal, &mut source, &mut app, &mut CrosstermEvents);
    ratatui::restore();
    result
}

/// The event loop: sample, draw, handle events, wait. Testable with a
/// scripted event source and a test backend.
pub fn loop_events<B: ratatui::backend::Backend>(
    terminal: &mut ratatui::Terminal<B>,
    source: &mut dyn Source,
    app: &mut App,
    events: &mut dyn EventSource,
) -> anyhow::Result<()> {
    let mut last = Instant::now();
    let mut first = true;
    while !app.quit {
        // The first tick has no previous sample: use one interval as the span,
        // so the first frame shows near-zero rates, not counters-since-boot.
        let dt = if first { app.interval } else { last.elapsed() };
        first = false;
        app.tick(source.sample(), dt);
        last = Instant::now();
        terminal
            .draw(|frame| crate::ui::render(frame, app))
            .map_err(|err| anyhow::anyhow!("{err}"))?;
        if let Some(pid) = app.take_confirmed_kill() {
            source.kill(pid);
        }
        let timeout = app.interval.saturating_sub(last.elapsed());
        match events.next(timeout) {
            Some(Event::Key(key)) => app.handle_key(key),
            Some(Event::Mouse(mouse)) => app.handle_mouse(mouse),
            Some(_) => {}
            None => {}
        }
    }
    Ok(())
}

/// Print one real sample as text and exit zero. No terminal needed.
fn selftest() -> anyhow::Result<()> {
    let mut source = RealSource::new()?;
    selftest_with(&mut source)
}

/// Print one sample as text; the source is injectable for tests. The text is
/// built in one buffer and written once, so the only I/O error point is the
/// final write.
fn selftest_with(source: &mut dyn Source) -> anyhow::Result<()> {
    let sample = source.sample();
    let mut text = String::new();
    let _ = writeln!(text, "rstop {} selftest", env!("CARGO_PKG_VERSION"));
    let _ = writeln!(
        text,
        "cpu: {} cores, total {}, freq {}, temp {}, load {}, procs {}",
        sample.cpu.per_core.len(),
        format::percent(f64::from(sample.cpu.total)),
        sample
            .cpu
            .freq_mhz
            .map(format::mhz)
            .unwrap_or_else(|| "-".into()),
        sample
            .cpu
            .temp_c
            .map(|t| format!("{t:.1} C"))
            .unwrap_or_else(|| "-".into()),
        sample
            .cpu
            .load
            .map(|l| format!("{:.2} {:.2} {:.2}", l[0], l[1], l[2]))
            .unwrap_or_else(|| "-".into()),
        sample.cpu.proc_count
    );
    let _ = writeln!(
        text,
        "mem: {} used of {}, swap {} used of {}",
        format::bytes(sample.mem.used),
        format::bytes(sample.mem.total),
        format::bytes(sample.mem.swap_used),
        format::bytes(sample.mem.swap_total)
    );
    let _ = writeln!(
        text,
        "net: {} interfaces, gpu: {}",
        sample.net.len(),
        sample.gpus.len()
    );
    let _ = writeln!(text, "disks: {}", sample.disks.len());
    let _ = writeln!(text, "procs: {}", sample.procs.len());
    let mut out = std::io::stdout();
    out.write_all(text.as_bytes())?;
    out.flush()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::system::Sample;
    use crossterm::event::{
        KeyCode, KeyEvent, KeyEventKind, KeyEventState, KeyModifiers, MouseEvent, MouseEventKind,
    };

    fn key(code: KeyCode) -> Event {
        Event::Key(KeyEvent {
            code,
            modifiers: KeyModifiers::NONE,
            kind: KeyEventKind::Press,
            state: KeyEventState::NONE,
        })
    }

    fn mouse(kind: MouseEventKind) -> Event {
        Event::Mouse(MouseEvent {
            kind,
            column: 0,
            row: 0,
            modifiers: KeyModifiers::NONE,
        })
    }

    #[test]
    fn loop_stops_on_quit_key() {
        let mut app = App::new(Config::default());
        let mut source = crate::system::FakeSource::new(vec![Sample::default()]);
        let mut events = ScriptEvents::default();
        events.queue.push_back(key(KeyCode::Char('j')));
        events.queue.push_back(key(KeyCode::Char('q')));
        let mut terminal =
            ratatui::Terminal::new(ratatui::backend::TestBackend::new(80, 24)).unwrap();
        loop_events(&mut terminal, &mut source, &mut app, &mut events).unwrap();
        assert!(app.quit);
    }

    #[test]
    fn loop_kills_through_source() {
        let mut app = App::new(Config::default());
        let mut sample = Sample::default();
        sample
            .procs
            .push(crate::system::fake::proc_row(42, "victim", 1.0, 0));
        let mut source = crate::system::FakeSource::new(vec![sample]);
        let mut events = ScriptEvents::default();
        events.queue.push_back(key(KeyCode::Char('d')));
        events.queue.push_back(key(KeyCode::Char('y')));
        events.queue.push_back(key(KeyCode::Char('q')));
        let mut terminal =
            ratatui::Terminal::new(ratatui::backend::TestBackend::new(80, 24)).unwrap();
        loop_events(&mut terminal, &mut source, &mut app, &mut events).unwrap();
        assert_eq!(source.kills(), &[42]);
    }

    #[test]
    fn loop_does_not_kill_before_or_without_a_yes() {
        let mut app = App::new(Config::default());
        let mut sample = Sample::default();
        sample
            .procs
            .push(crate::system::fake::proc_row(42, "survivor", 1.0, 0));
        let mut source = crate::system::FakeSource::new(vec![sample]);
        let mut events = ScriptEvents::default();
        events.queue.push_back(key(KeyCode::Char('d')));
        events.queue.push_back(key(KeyCode::Char('n')));
        events.queue.push_back(key(KeyCode::Char('q')));
        let mut terminal =
            ratatui::Terminal::new(ratatui::backend::TestBackend::new(80, 24)).unwrap();
        loop_events(&mut terminal, &mut source, &mut app, &mut events).unwrap();
        assert!(source.kills().is_empty());
    }

    #[test]
    fn loop_handles_resize_and_paste() {
        let mut app = App::new(Config::default());
        let mut source = crate::system::FakeSource::new(vec![Sample::default()]);
        let mut events = ScriptEvents::default();
        events.queue.push_back(Event::Resize(80, 24));
        events.queue.push_back(Event::Paste("text".into()));
        events.queue.push_back(mouse(MouseEventKind::ScrollDown));
        events.queue.push_back(key(KeyCode::Char('q')));
        let mut terminal =
            ratatui::Terminal::new(ratatui::backend::TestBackend::new(80, 24)).unwrap();
        loop_events(&mut terminal, &mut source, &mut app, &mut events).unwrap();
        assert!(app.quit);
    }

    #[test]
    fn cli_parses_flags() {
        let cli = Cli::try_parse_from(["rstop", "--selftest", "--config", "/tmp/x.toml"]).unwrap();
        assert!(cli.selftest);
        assert_eq!(cli.config, Some(std::path::PathBuf::from("/tmp/x.toml")));
        let cli = Cli::try_parse_from(["rstop"]).unwrap();
        assert!(!cli.selftest);
        assert_eq!(cli.config, None);
    }

    #[test]
    fn selftest_runs_without_a_terminal() {
        assert!(run_with(["rstop", "--selftest"]).is_ok());
    }

    #[test]
    fn selftest_prints_fallbacks_for_missing_fields() {
        // An empty sample has no frequency, temperature or load: every "-"
        // fallback arm must run and the output must stay well formed.
        let mut source = crate::system::FixedSource::new(Sample::default());
        assert!(selftest_with(&mut source).is_ok());
    }

    #[test]
    fn selftest_formats_a_present_temperature() {
        // The temperature closure runs only when the sample carries one.
        // A fixed test sample pins this line on every runner, so the
        // coverage gate does not depend on the runner's thermal sensors.
        let mut sample = Sample::default();
        sample.cpu.temp_c = Some(55.5);
        let mut source = crate::system::FixedSource::new(sample);
        assert!(selftest_with(&mut source).is_ok());
    }

    #[test]
    fn loop_tolerates_timeouts_before_a_quit() {
        struct TimeoutsThenQuit {
            calls: u32,
        }
        impl EventSource for TimeoutsThenQuit {
            fn next(&mut self, _timeout: Duration) -> Option<Event> {
                self.calls += 1;
                if self.calls <= 2 {
                    None
                } else {
                    Some(key(KeyCode::Char('q')))
                }
            }
        }
        let mut app = App::new(Config::default());
        let mut source = crate::system::FakeSource::new(vec![Sample::default()]);
        let mut events = TimeoutsThenQuit { calls: 0 };
        let mut terminal =
            ratatui::Terminal::new(ratatui::backend::TestBackend::new(80, 24)).unwrap();
        loop_events(&mut terminal, &mut source, &mut app, &mut events).unwrap();
        assert!(app.quit);
    }

    #[test]
    fn crossterm_events_survive_without_a_terminal() {
        // No tty in a test run: poll fails or times out; next() must give None.
        let mut events = CrosstermEvents;
        assert!(events.next(Duration::from_millis(0)).is_none());
    }
}
