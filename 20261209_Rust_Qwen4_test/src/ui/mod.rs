// Rendering: layout and widgets. Pure functions over App and Frame.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

use std::collections::VecDeque;
use std::time::{SystemTime, UNIX_EPOCH};

use ratatui::Frame;
use ratatui::layout::{Alignment, Constraint, Layout, Rect};
use ratatui::style::{Modifier, Style};
use ratatui::text::{Line, Span, Text};
use ratatui::widgets::{Block, Cell, Paragraph, Row, Sparkline, Table, TableState};

use crate::app::{App, Mode};
use crate::format;
use crate::theme::Theme;

/// Draw the whole screen: outer frame, status bar, the box grid, the
/// process table and the help bar. The layout follows btop: a left column
/// with CPU over memory and disk over network, and the process table on the
/// right at full height.
pub fn render(frame: &mut Frame, app: &mut App) {
    let area = frame.area();
    let outer = Block::bordered().border_style(Style::new().fg(app.theme.border));
    frame.render_widget(&outer, area);
    let inner = outer.inner(area);
    let [status_area, body_area] =
        Layout::vertical([Constraint::Length(1), Constraint::Min(0)]).areas(inner);
    status_bar(frame, status_area, app);
    let [left_area, right_area] =
        Layout::horizontal([Constraint::Percentage(52), Constraint::Min(1)]).areas(body_area);
    let net_height = if app.config.show_network { 8 } else { 0 };
    let [cpu_area, mid_area, net_area] = Layout::vertical([
        Constraint::Min(6),
        Constraint::Length(9),
        Constraint::Length(net_height),
    ])
    .areas(left_area);
    cpu_block(frame, cpu_area, app);
    let [mem_area, disk_area] =
        Layout::horizontal([Constraint::Percentage(50), Constraint::Percentage(50)])
            .areas(mid_area);
    mem_block(frame, mem_area, app);
    if app.config.show_disk {
        disk_block(frame, disk_area, app);
    }
    if app.config.show_network {
        net_block(frame, net_area, app);
    }
    let [procs_area, help_area] =
        Layout::vertical([Constraint::Min(4), Constraint::Length(1)]).areas(right_area);
    procs_table(frame, procs_area, app);
    help_bar(frame, help_area, app);
}

/// A bordered block with a themed title.
fn titled(app: &App, title: String) -> Block<'static> {
    Block::bordered()
        .title(title)
        .title_style(Style::new().fg(app.theme.accent))
        .border_style(Style::new().fg(app.theme.border))
}

/// Used share of total, as 0..=100. A zero total gives 0.
fn pct(used: u64, total: u64) -> f64 {
    if total == 0 {
        0.0
    } else {
        used as f64 / total as f64 * 100.0
    }
}

/// The top row: box chips on the left, clock, battery and update speed on
/// the right.
fn status_bar(frame: &mut Frame, area: Rect, app: &App) {
    if area.is_empty() {
        return;
    }
    let [left_area, right_area] =
        Layout::horizontal([Constraint::Min(0), Constraint::Min(0)]).areas(area);
    let chip_style = Style::new().fg(app.theme.accent);
    let chips = Line::from(vec![
        Span::styled(" ¹cpu ", chip_style),
        Span::styled(" ²mem ", chip_style),
        Span::styled(" ³net ", chip_style),
        Span::styled(" ⁴disk ", chip_style),
        Span::styled(" ⁵proc ", chip_style),
    ]);
    frame.render_widget(Paragraph::new(chips), left_area);
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let mut right = vec![Span::raw(format::clock(now, app.tz_offset_secs))];
    if let Some(charge) = app.current.battery_pct {
        right.push(Span::raw(format!("  BAT {charge}%")));
    }
    right.push(Span::raw(format!("  — {}ms +", app.interval.as_millis())));
    frame.render_widget(
        Paragraph::new(Line::from(right)).alignment(Alignment::Right),
        right_area,
    );
}

/// The CPU box: per-core bars and the history graph side by side, with one
/// info line below and one line per GPU.
fn cpu_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(
        app,
        format!(
            " ¹ CPU {} ",
            format::percent(f64::from(app.current.cpu.total))
        ),
    );
    frame.render_widget(&block, area);
    let inner = block.inner(area);
    if inner.is_empty() {
        return;
    }
    let gpu_lines = if app.config.show_gpu {
        app.current.gpus.len()
    } else {
        0
    };
    let info_height = (1 + gpu_lines).min(inner.height as usize) as u16;
    let [main_area, info_area] =
        Layout::vertical([Constraint::Min(0), Constraint::Length(info_height)]).areas(inner);
    // One blank column between the core grid and the history graph, so the
    // graph edge never touches the percent text.
    let [cores_area, _, graph_area] = Layout::horizontal([
        Constraint::Percentage(50),
        Constraint::Length(1),
        Constraint::Percentage(50),
    ])
    .areas(main_area);
    draw_cores(frame, cores_area, &app.current.cpu.per_core, &app.theme);
    let style = Style::new().fg(app.theme.usage(f64::from(app.current.cpu.total)));
    draw_history(frame, graph_area, &app.cpu_hist, 100, style);
    frame.render_widget(Paragraph::new(cpu_info(app)), info_area);
}

/// The CPU info lines: frequency, load, temperature, process count, uptime,
/// then one line per GPU.
fn cpu_info(app: &App) -> Text<'static> {
    let cpu = &app.current.cpu;
    let freq = cpu.freq_mhz.map(format::mhz).unwrap_or_else(|| "-".into());
    let temp = cpu
        .temp_c
        .map(|t| format!("{t:.1} C"))
        .unwrap_or_else(|| "-".into());
    let load = cpu
        .load
        .map(|l| format!("{:.2} {:.2} {:.2}", l[0], l[1], l[2]))
        .unwrap_or_else(|| "-".into());
    let mut lines = vec![Line::from(format!(
        "{freq}  load {load}  temp {temp}  procs {}  up {}",
        cpu.proc_count,
        format::uptime(app.current.uptime_secs)
    ))];
    if app.config.show_gpu {
        for gpu in &app.current.gpus {
            let util = gpu
                .util
                .map(|u| format::percent(f64::from(u)))
                .unwrap_or_else(|| "-".into());
            let mem = match (gpu.mem_used, gpu.mem_total) {
                (Some(used), Some(total)) => {
                    format!("{}/{}", format::bytes(used), format::bytes(total))
                }
                _ => "-".into(),
            };
            lines.push(Line::from(format!("{}  {}  vram {}", gpu.name, util, mem)));
        }
    }
    Text::from(lines)
}

/// One row per core: a "Cn" label, a block bar and the percent. Two columns
/// of cores when the area is wide enough.
fn draw_cores(frame: &mut Frame, area: Rect, values: &[f32], theme: &Theme) {
    if area.is_empty() || values.is_empty() {
        return;
    }
    let cols = if area.width >= 48 { 2 } else { 1 };
    let cell = (area.width as usize / cols).max(1);
    let rows = values.len().div_ceil(cols).min(area.height as usize);
    let buf = frame.buffer_mut();
    for row in 0..rows {
        for col in 0..cols {
            let index = row * cols + col;
            if index >= values.len() {
                break;
            }
            let value = values[index].clamp(0.0, 100.0) as f64;
            let label = format!("C{index:<2} ");
            let percent_text = format!("{:>6}", format::percent(value));
            let bar_width = cell.saturating_sub(label.chars().count() + 7).max(1);
            let filled = ((value / 100.0) * bar_width as f64).round() as usize;
            let bar = "█".repeat(filled) + &"░".repeat(bar_width - filled);
            buf.set_stringn(
                area.x + (col * cell) as u16,
                area.y + row as u16,
                format!("{label}{bar} {percent_text}"),
                cell,
                Style::new().fg(theme.usage(value)),
            );
        }
    }
}

/// Draw a history as a filled area graph: one column per sample, newest right.
/// The value scale is 0..=max; values above max clamp to the full height.
fn draw_history(frame: &mut Frame, area: Rect, values: &VecDeque<u64>, max: u64, style: Style) {
    if area.is_empty() || values.is_empty() || max == 0 {
        return;
    }
    let width = area.width as usize;
    let height = area.height as usize;
    let offset = values.len().saturating_sub(width);
    for row in 0..height {
        let from_bottom = (height - 1 - row) as f64;
        let mut line = String::with_capacity(width);
        for col in 0..width {
            let idx = offset + col;
            let filled = if idx < values.len() {
                ((values[idx] as f64 / max as f64) * height as f64).min(height as f64)
            } else {
                0.0
            };
            line.push(if filled > from_bottom { '█' } else { ' ' });
        }
        frame.buffer_mut().set_stringn(
            area.x,
            area.y + row as u16,
            line,
            area.width as usize,
            style,
        );
    }
}

/// The memory box: one row per category with a bar, then a history graph.
fn mem_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(app, " ² MEMORY ".into());
    frame.render_widget(&block, area);
    let inner = block.inner(area);
    if inner.is_empty() {
        return;
    }
    let mem = &app.current.mem;
    let [rows_area, graph_area] =
        Layout::vertical([Constraint::Length(6), Constraint::Min(0)]).areas(inner);
    let rows = [
        ("Total", mem.total, None),
        ("Used", mem.used, Some(pct(mem.used, mem.total))),
        (
            "Available",
            mem.available,
            Some(pct(mem.available, mem.total)),
        ),
        (
            "Cached",
            mem.cached,
            Some(pct(mem.cached, mem.total.max(1))),
        ),
        (
            "Buffers",
            mem.buffers,
            Some(pct(mem.buffers, mem.total.max(1))),
        ),
        (
            "Swap",
            mem.swap_used,
            Some(pct(mem.swap_used, mem.swap_total)),
        ),
    ];
    let bar_space = (inner.width as usize).saturating_sub(24);
    let lines = rows
        .iter()
        .map(|(label, value, share)| {
            let bar = match share {
                Some(share) if bar_space >= 1 => {
                    let filled = ((share / 100.0) * bar_space as f64).round() as usize;
                    Span::styled(
                        format!("{}{}", "█".repeat(filled), "░".repeat(bar_space - filled)),
                        Style::new().fg(app.theme.usage(*share)),
                    )
                }
                _ => Span::raw(""),
            };
            Line::from(vec![
                Span::raw(format!("{:<10}", label)),
                bar,
                Span::raw(format!("{:>14}", format::bytes(*value))),
            ])
        })
        .collect::<Vec<_>>();
    frame.render_widget(Paragraph::new(Text::from(lines)), rows_area);
    let style = Style::new().fg(app.theme.usage(pct(mem.used, mem.total)));
    draw_history(frame, graph_area, &app.mem_hist, mem.total.max(1), style);
}

/// The network box: download and upload sparklines, then one line per
/// interface.
fn net_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(app, " ³ NETWORK ".into());
    frame.render_widget(&block, area);
    let inner = block.inner(area);
    if inner.is_empty() {
        return;
    }
    let [rx, tx, lines] = Layout::vertical([
        Constraint::Length(1),
        Constraint::Length(1),
        Constraint::Min(0),
    ])
    .areas(inner);
    frame.render_widget(
        Sparkline::default()
            .data(app.rx_hist.iter().copied().collect::<Vec<u64>>())
            .style(Style::new().fg(app.theme.accent)),
        rx,
    );
    frame.render_widget(
        Sparkline::default()
            .data(app.tx_hist.iter().copied().collect::<Vec<u64>>())
            .style(Style::new().fg(app.theme.accent_dim)),
        tx,
    );
    let mut text = Vec::new();
    for (name, rx_rate, tx_rate) in &app.net_rates {
        text.push(Line::from(format!(
            "{name}: down {} up {}",
            format::rate(*rx_rate),
            format::rate(*tx_rate)
        )));
    }
    if text.is_empty() {
        text.push(Line::from("no interfaces"));
    }
    frame.render_widget(Paragraph::new(Text::from(text)), lines);
}

/// The disk box: one line per mount with IO arrows, used space and percent.
fn disk_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(app, " ⁴ DISK ".into());
    frame.render_widget(&block, area);
    let inner = block.inner(area);
    if inner.is_empty() {
        return;
    }
    let mut text = Vec::new();
    for disk in &app.current.disks {
        let used = pct(disk.total.saturating_sub(disk.available), disk.total);
        let rates = app
            .disk_rates
            .iter()
            .find(|(name, _, _)| *name == disk.name);
        let rate = rates
            .map(|(_, read, write)| format!("▲{} ▼{}", format::rate(*read), format::rate(*write)))
            .unwrap_or_default();
        text.push(Line::from(format!(
            "{:<12} {} {}/{} {}",
            disk.mount,
            rate,
            format::bytes(disk.total.saturating_sub(disk.available)),
            format::bytes(disk.total),
            format::percent(used)
        )));
    }
    if text.is_empty() {
        text.push(Line::from("no disks"));
    }
    frame.render_widget(Paragraph::new(Text::from(text)), inner);
}

/// The process table: PID, name, CPU, memory and user, with a sort arrow on
/// the active column and a visible/total count in the title.
fn procs_table(frame: &mut Frame, area: Rect, app: &mut App) {
    let block = titled(
        app,
        format!(
            " ⁵ PROCESSES sort:{} {}/{} ",
            app.sort.label(),
            app.view.len(),
            app.current.procs.len()
        ),
    );
    frame.render_widget(&block, area);
    let inner = block.inner(area);
    if inner.is_empty() {
        return;
    }
    // Keep the selected row inside the visible window.
    let visible = inner.height as usize;
    if visible > 0 {
        if app.selected < app.scroll {
            app.scroll = app.selected;
        }
        if app.selected >= app.scroll + visible {
            app.scroll = app.selected + 1 - visible;
        }
    }
    let rows: Vec<Row> = app
        .view
        .iter()
        .map(|row| {
            Row::new(vec![
                Cell::new(format!("{:>7}", row.proc.pid)),
                Cell::new(format!(
                    "{}{}",
                    "  ".repeat(row.depth),
                    format::truncate(&row.proc.name, 24)
                ))
                .style(Style::new().fg(app.theme.accent)),
                Cell::new(format!("{:.1}", row.proc.cpu))
                    .style(Style::new().fg(app.theme.usage(f64::from(row.proc.cpu)))),
                Cell::new(format::bytes(row.proc.mem)),
                Cell::new(row.proc.user.as_deref().unwrap_or("?")),
            ])
        })
        .collect();
    let header = |label: &str, active: bool| {
        Cell::new(if active {
            format!("{label} {}", app.sort.arrow())
        } else {
            label.into()
        })
        .style(Style::new().add_modifier(Modifier::BOLD))
    };
    let table = Table::new(
        rows,
        [
            Constraint::Length(8),
            Constraint::Min(12),
            Constraint::Length(7),
            Constraint::Length(10),
            Constraint::Length(12),
        ],
    )
    .header(Row::new(vec![
        header("PID", app.sort == crate::config::ProcSort::Pid),
        header("NAME", app.sort == crate::config::ProcSort::Name),
        header("CPU", app.sort == crate::config::ProcSort::Cpu),
        header("MEM", app.sort == crate::config::ProcSort::Mem),
        header("USER", false),
    ]))
    .row_highlight_style(Style::new().bg(app.theme.selected))
    .highlight_symbol("> ");
    let mut state = TableState::default().with_selected(Some(app.selected));
    state.scroll_down_by(app.scroll as u16);
    frame.render_stateful_widget(table, inner, &mut state);
}

/// The help bar under the process table: keys for the current mode.
fn help_bar(frame: &mut Frame, area: Rect, app: &App) {
    if area.is_empty() {
        return;
    }
    let spans = match app.mode {
        Mode::Search => vec![Span::styled(
            format!(" search: {} ", app.search),
            Style::new().add_modifier(Modifier::REVERSED),
        )],
        Mode::ConfirmKill => vec![Span::styled(
            " kill selected process? y/n ",
            Style::new().add_modifier(Modifier::REVERSED | Modifier::BOLD),
        )],
        Mode::Normal => {
            if app.help {
                vec![Span::styled(
                    " q quit  j/k/Up/Down move  PgUp/PgDn page  g/G first/last  m sort  t tree  / search  d/F9 kill  +/- speed  c theme  ? help",
                    Style::new(),
                )]
            } else {
                vec![Span::styled(
                    format!(
                        " q quit  j/k move  m sort:{}  t tree:{}  / search  d kill  +/- speed  c theme  ? help",
                        app.sort.label(),
                        if app.tree { "on" } else { "off" }
                    ),
                    Style::new(),
                )]
            }
        }
    };
    frame.render_widget(Paragraph::new(Line::from(spans)), area);
}
#[cfg(test)]
mod tests {
    use std::time::Duration;

    use ratatui::backend::TestBackend;

    use super::*;
    use crate::app::{App, Mode};
    use crate::config::{Config, ProcSort};
    use crate::system::{
        CpuSample, DiskSample, GpuSample, MemSample, NetIface, ProcSample, Sample,
    };

    fn rich_sample() -> Sample {
        Sample {
            cpu: CpuSample {
                total: 42.0,
                per_core: vec![10.0, 95.0],
                freq_mhz: Some(2400.0),
                temp_c: Some(50.0),
                load: Some([0.1, 0.2, 0.3]),
                proc_count: 7,
            },
            mem: MemSample {
                total: 100,
                used: 80,
                available: 20,
                swap_total: 10,
                swap_used: 5,
                buffers: 1,
                cached: 2,
            },
            net: vec![NetIface {
                name: "eth0".into(),
                rx: 10,
                tx: 20,
            }],
            disks: vec![DiskSample {
                name: "sda".into(),
                mount: "/".into(),
                total: 100,
                available: 40,
                read: 0,
                write: 0,
            }],
            gpus: vec![GpuSample {
                name: "GPU0".into(),
                util: Some(1.0),
                mem_used: Some(1),
                mem_total: Some(2),
            }],
            procs: vec![ProcSample {
                pid: 1,
                name: "init".into(),
                cpu: 1.0,
                mem: 1,
                vmem: 0,
                ppid: None,
                user: Some("root".into()),
            }],
            uptime_secs: 60,
            battery_pct: Some(87),
        }
    }

    /// Draw one frame and return the screen as text, one line per row.
    fn screen(app: &mut App, width: u16, height: u16) -> String {
        let mut terminal = ratatui::Terminal::new(TestBackend::new(width, height)).unwrap();
        terminal.draw(|frame| render(frame, app)).unwrap();
        let buf = terminal.backend().buffer();
        buf.content()
            .chunks(buf.area().width as usize)
            .map(|row| row.iter().map(|cell| cell.symbol()).collect::<String>())
            .collect::<Vec<_>>()
            .join("\n")
    }

    #[test]
    fn renders_every_section() {
        let mut app = App::new(Config::default());
        app.tick(rich_sample(), Duration::from_secs(1));
        let view = screen(&mut app, 100, 30);
        for title in ["CPU", "MEMORY", "NETWORK", "DISK", "GPU", "PROCESSES"] {
            assert!(view.contains(title), "missing {title}");
        }
        assert!(view.contains("init"));
        assert!(view.contains("42.0%"));
    }

    #[test]
    fn renders_a_tiny_terminal() {
        let mut app = App::new(Config::default());
        app.tick(rich_sample(), Duration::from_secs(1));
        let _ = screen(&mut app, 6, 6);
        let _ = screen(&mut app, 1, 1);
    }

    #[test]
    fn hidden_sections_stay_hidden() {
        let config = Config {
            show_network: false,
            show_disk: false,
            show_gpu: false,
            ..Config::default()
        };
        let mut app = App::new(config);
        app.tick(rich_sample(), Duration::from_secs(1));
        let view = screen(&mut app, 100, 30);
        assert!(!view.contains("NETWORK"));
        assert!(!view.contains("DISK"));
        assert!(!view.contains("GPU"));
        assert!(view.contains("CPU"));
    }

    #[test]
    fn help_bar_follows_the_mode() {
        let mut app = App::new(Config::default());
        app.tick(Sample::default(), Duration::from_secs(1));
        assert!(screen(&mut app, 100, 30).contains("q quit"));
        app.mode = Mode::Search;
        assert!(screen(&mut app, 100, 30).contains("search:"));
        app.mode = Mode::ConfirmKill;
        assert!(screen(&mut app, 100, 30).contains("kill selected"));
        app.mode = Mode::Normal;
        app.help = true;
        assert!(screen(&mut app, 100, 30).contains("PgUp/PgDn"));
    }

    #[test]
    fn narrow_terminal_wraps_core_grid() {
        // More cores than columns: the grid must stop at the last full row.
        let mut sample = rich_sample();
        sample.cpu.per_core = (0..40).map(|i| i as f32).collect();
        let mut app = App::new(Config::default());
        app.tick(sample, Duration::from_secs(1));
        let _ = screen(&mut app, 10, 30);
        let _ = screen(&mut app, 200, 30);
    }

    #[test]
    fn gpu_without_counters_and_scroll_clamp() {
        let mut app = App::new(Config::default());
        let mut sample = rich_sample();
        sample.gpus[0].util = None;
        sample.gpus[0].mem_used = None;
        sample.gpus[0].mem_total = None;
        app.tick(sample, Duration::from_secs(1));
        // A selection beyond the visible rows must move the scroll window.
        app.selected = 50;
        app.scroll = 0;
        let _ = screen(&mut app, 100, 30);
        assert!(app.scroll > 0);
    }

    #[test]
    fn empty_sections_say_so() {
        let mut app = App::new(Config::default());
        app.tick(Sample::default(), Duration::from_secs(1));
        let view = screen(&mut app, 100, 30);
        assert!(view.contains("no interfaces"));
        assert!(view.contains("no disks"));
    }

    #[test]
    fn status_bar_shows_clock_battery_and_interval() {
        let mut app = App::new(Config::default());
        app.tick(rich_sample(), Duration::from_secs(1));
        let view = screen(&mut app, 100, 30);
        assert!(view.contains("BAT 87%"));
        assert!(view.contains("— 1000ms +"));
        // The clock is HH:MM:SS, local time or UTC.
        assert!(view.contains(':'));
        // Battery hidden when the machine has none.
        let mut app = App::new(Config::default());
        let mut sample = rich_sample();
        sample.battery_pct = None;
        app.tick(sample, Duration::from_secs(1));
        assert!(!screen(&mut app, 100, 30).contains("BAT"));
    }

    #[test]
    fn proc_title_counts_and_header_shows_the_sort_arrow() {
        let mut app = App::new(Config::default());
        app.tick(rich_sample(), Duration::from_secs(1));
        let view = screen(&mut app, 100, 30);
        assert!(view.contains("1/1"));
        assert!(view.contains("CPU ↓"));
        app.sort = ProcSort::Pid;
        app.tick(rich_sample(), Duration::from_secs(1));
        assert!(screen(&mut app, 100, 30).contains("PID ↑"));
    }

    #[test]
    fn mem_box_lists_every_category() {
        let mut app = App::new(Config::default());
        app.tick(rich_sample(), Duration::from_secs(1));
        let view = screen(&mut app, 100, 30);
        for row in ["Total", "Used", "Available", "Cached", "Buffers", "Swap"] {
            assert!(view.contains(row), "missing mem row {row}");
        }
    }

    #[test]
    fn core_rows_carry_label_bar_and_percent() {
        let mut app = App::new(Config::default());
        let mut sample = rich_sample();
        sample.cpu.per_core = (0..4).map(|i| 25.0 * (i as f32 + 1.0)).collect();
        app.tick(sample, Duration::from_secs(1));
        let view = screen(&mut app, 100, 30);
        assert!(view.contains("C0"));
        assert!(view.contains("C3"));
        assert!(view.contains("100.0%"));
    }

    #[test]
    fn zero_totals_show_zero_not_nan() {
        let mut app = App::new(Config::default());
        let mut sample = rich_sample();
        sample.mem.total = 0;
        sample.disks[0].total = 0;
        app.tick(sample, Duration::from_secs(1));
        let view = screen(&mut app, 100, 30);
        assert!(view.contains("0.0%"));
        assert!(!view.contains("NaN"));
    }

    #[test]
    fn scroll_clamp_lands_exactly_on_the_last_visible_row() {
        let mut app = App::new(Config::default());
        let procs: Vec<ProcSample> = (0..10)
            .map(|i| ProcSample {
                pid: i as u32,
                name: format!("p{i}"),
                cpu: 0.0,
                mem: 0,
                vmem: 0,
                ppid: None,
                user: None,
            })
            .collect();
        let mut sample = rich_sample();
        sample.procs = procs;
        app.tick(sample, Duration::from_secs(1));
        // At 30 rows the process table shows 24 rows; a selection of 50 must
        // put the first visible row at 50 + 1 - 24 = 27.
        app.selected = 50;
        app.scroll = 0;
        let _ = screen(&mut app, 100, 30);
        assert_eq!(app.scroll, 27);
    }

    #[test]
    fn core_grid_breaks_when_the_values_run_out() {
        // Three cores fill two columns: the last row is partial and the
        // grid must stop drawing instead of reading past the values.
        let app = App::new(Config::default());
        let mut terminal = ratatui::Terminal::new(TestBackend::new(60, 8)).unwrap();
        terminal
            .draw(|frame| draw_cores(frame, frame.area(), &[10.0, 20.0, 30.0], &app.theme))
            .unwrap();
        let buf = terminal.backend().buffer();
        let text: String = buf
            .content()
            .chunks(buf.area().width as usize)
            .map(|row| row.iter().map(|cell| cell.symbol()).collect::<String>())
            .collect::<Vec<_>>()
            .join("\n");
        assert!(text.contains("C2"));
    }

    #[test]
    fn scroll_clamp_follows_the_selection_both_ways() {
        let mut app = App::new(Config::default());
        let procs: Vec<ProcSample> = (0..10)
            .map(|i| ProcSample {
                pid: i as u32,
                name: format!("p{i}"),
                cpu: 0.0,
                mem: 0,
                vmem: 0,
                ppid: None,
                user: None,
            })
            .collect();
        let mut sample = rich_sample();
        sample.procs = procs;
        app.tick(sample, Duration::from_secs(1));
        // A selection above the scroll window pulls the window back up.
        app.scroll = 5;
        app.selected = 2;
        let _ = screen(&mut app, 100, 30);
        assert_eq!(app.scroll, 2);
        // A selection below the window pushes the window down.
        app.selected = 29;
        let _ = screen(&mut app, 100, 30);
        assert_eq!(app.scroll, 6);
    }
}
