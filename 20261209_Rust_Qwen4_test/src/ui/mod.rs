// Rendering: layout and widgets. Pure functions over App and Frame.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

use std::collections::VecDeque;

use ratatui::Frame;
use ratatui::layout::{Constraint, Layout, Rect};
use ratatui::style::{Modifier, Style};
use ratatui::text::{Line, Span, Text};
use ratatui::widgets::{Block, Cell, Gauge, Paragraph, Row, Sparkline, Table, TableState};

use crate::app::{App, Mode};
use crate::format;
use crate::theme::Theme;

/// Draw the whole screen: two info rows, the process table, the help bar.
pub fn render(frame: &mut Frame, app: &mut App) {
    let area = frame.area();
    let [top, mid, procs_area, help_area] = Layout::vertical([
        Constraint::Length(10),
        Constraint::Length(7),
        Constraint::Min(4),
        Constraint::Length(1),
    ])
    .areas(area);
    let [cpu_area, mem_area, net_area] = Layout::horizontal([
        Constraint::Percentage(50),
        Constraint::Percentage(25),
        Constraint::Percentage(25),
    ])
    .areas(top);
    let [disk_area, gpu_area, sys_area] = Layout::horizontal([
        Constraint::Percentage(50),
        Constraint::Percentage(25),
        Constraint::Percentage(25),
    ])
    .areas(mid);
    cpu_block(frame, cpu_area, app);
    mem_block(frame, mem_area, app);
    if app.config.show_network {
        net_block(frame, net_area, app);
    }
    if app.config.show_disk {
        disk_block(frame, disk_area, app);
    }
    if app.config.show_gpu && !app.current.gpus.is_empty() {
        gpu_block(frame, gpu_area, app);
    }
    sys_block(frame, sys_area, app);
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

fn cpu_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(
        app,
        format!(
            " CPU {} ",
            format::percent(f64::from(app.current.cpu.total))
        ),
    );
    frame.render_widget(&block, area);
    let inner = block.inner(area);
    if inner.is_empty() {
        return;
    }
    let core_rows = core_grid_rows(app.current.cpu.per_core.len(), inner.width);
    let [info, graph, cores] = Layout::vertical([
        Constraint::Length(2),
        Constraint::Min(0),
        Constraint::Length(core_rows),
    ])
    .areas(inner);
    frame.render_widget(Paragraph::new(info_text(app)), info);
    let style = Style::new().fg(app.theme.usage(f64::from(app.current.cpu.total)));
    draw_history(frame, graph, &app.cpu_hist, 100, style);
    draw_cores(frame, cores, &app.current.cpu.per_core, &app.theme);
}

/// Rows the core bar grid needs: n bars in width columns, at least one row.
fn core_grid_rows(n: usize, width: u16) -> u16 {
    if n == 0 || width == 0 {
        return 0;
    }
    let cols = n.min(width as usize);
    (n.div_ceil(cols) as u16).max(1)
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

/// The two CPU info lines: totals and the usage history.
fn info_text(app: &App) -> Text<'static> {
    let cpu = &app.current.cpu;
    let total_style = Style::new()
        .fg(app.theme.usage(f64::from(cpu.total)))
        .add_modifier(Modifier::BOLD);
    let freq = cpu.freq_mhz.map(format::mhz).unwrap_or_else(|| "-".into());
    let temp = cpu
        .temp_c
        .map(|t| format!("{t:.1} C"))
        .unwrap_or_else(|| "-".into());
    let load = cpu
        .load
        .map(|l| format!("{:.2} {:.2} {:.2}", l[0], l[1], l[2]))
        .unwrap_or_else(|| "-".into());
    Text::from(vec![
        Line::from(vec![
            Span::styled(
                format!("{:>6}", format::percent(f64::from(cpu.total))),
                total_style,
            ),
            Span::raw(format!(
                "  {freq}  {temp}  load {load}  procs {}  up {}",
                cpu.proc_count,
                format::uptime(app.current.uptime_secs)
            )),
        ]),
        Line::from(""),
    ])
}

/// One mini bar per core, in a grid that fits the area.
fn draw_cores(frame: &mut Frame, area: Rect, values: &[f32], theme: &Theme) {
    if area.is_empty() || values.is_empty() {
        return;
    }
    let cols = values.len().min(area.width as usize);
    let rows = core_grid_rows(values.len(), area.width) as usize;
    let cell = (area.width as usize / cols).max(1);
    let buf = frame.buffer_mut();
    for row in 0..rows {
        for col in 0..cols {
            let index = row * cols + col;
            if index >= values.len() {
                break;
            }
            let value = values[index].clamp(0.0, 100.0) as f64;
            let filled = ((value / 100.0) * cell as f64).round() as usize;
            let bar = "█".repeat(filled) + &"░".repeat(cell - filled);
            buf.set_stringn(
                area.x + (col * cell) as u16,
                area.y + row as u16,
                bar,
                cell,
                Style::new().fg(theme.usage(value)),
            );
        }
    }
}

fn mem_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(app, " MEMORY ".into());
    frame.render_widget(&block, area);
    let inner = block.inner(area);
    if inner.is_empty() {
        return;
    }
    let [ram, swap, graph, text] = Layout::vertical([
        Constraint::Length(1),
        Constraint::Length(1),
        Constraint::Max(3),
        Constraint::Min(0),
    ])
    .areas(inner);
    let mem = &app.current.mem;
    frame.render_widget(gauge(app, mem.used, mem.total, "RAM"), ram);
    frame.render_widget(gauge(app, mem.swap_used, mem.swap_total, "SWAP"), swap);
    let style = Style::new().fg(app.theme.usage(pct(mem.used, mem.total)));
    draw_history(frame, graph, &app.mem_hist, mem.total.max(1), style);
    frame.render_widget(
        Paragraph::new(Text::from(vec![
            Line::from(format!(
                "used {}  available {}",
                format::bytes(mem.used),
                format::bytes(mem.available)
            )),
            Line::from(format!(
                "buffers {}  cached {}",
                format::bytes(mem.buffers),
                format::bytes(mem.cached)
            )),
        ])),
        text,
    );
}

/// A one-row gauge for used over total.
fn gauge(app: &App, used: u64, total: u64, label: &str) -> Gauge<'static> {
    let value = pct(used, total);
    Gauge::default()
        .percent(value as u16)
        .label(format!(
            "{label} {}/{}",
            format::bytes(used),
            format::bytes(total)
        ))
        .gauge_style(Style::new().fg(app.theme.usage(value)))
}

fn net_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(app, " NETWORK ".into());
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

fn disk_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(app, " DISK ".into());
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
            .map(|(_, read, write)| {
                format!(
                    "read {} write {}",
                    format::rate(*read),
                    format::rate(*write)
                )
            })
            .unwrap_or_default();
        text.push(Line::from(format!(
            "{} {}/{} {} {}",
            disk.mount,
            format::bytes(disk.total.saturating_sub(disk.available)),
            format::bytes(disk.total),
            format::percent(used),
            rate
        )));
    }
    if text.is_empty() {
        text.push(Line::from("no disks"));
    }
    frame.render_widget(Paragraph::new(Text::from(text)), inner);
}

fn gpu_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(app, " GPU ".into());
    frame.render_widget(&block, area);
    let inner = block.inner(area);
    if inner.is_empty() {
        return;
    }
    let mut text = Vec::new();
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
        text.push(Line::from(format!("{}: {}  vram {}", gpu.name, util, mem)));
    }
    frame.render_widget(Paragraph::new(Text::from(text)), inner);
}

fn sys_block(frame: &mut Frame, area: Rect, app: &App) {
    let block = titled(app, " SYSTEM ".into());
    frame.render_widget(&block, area);
    let inner = block.inner(area);
    if inner.is_empty() {
        return;
    }
    let text = Text::from(vec![
        Line::from(format!(
            "host {}",
            sysinfo::System::host_name().unwrap_or_default()
        )),
        Line::from(format!(
            "os {}",
            sysinfo::System::long_os_version().unwrap_or_default()
        )),
        Line::from(format!(
            "kernel {}",
            sysinfo::System::kernel_version().unwrap_or_default()
        )),
        Line::from(format!("up {}", format::uptime(app.current.uptime_secs))),
    ]);
    frame.render_widget(Paragraph::new(text), inner);
}

fn procs_table(frame: &mut Frame, area: Rect, app: &mut App) {
    let block = titled(app, format!(" PROCESSES sort:{} ", app.sort.label()));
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
                )),
                Cell::new(format!("{:.1}", row.proc.cpu)),
                Cell::new(format::bytes(row.proc.mem)),
                Cell::new(row.proc.user.as_deref().unwrap_or("?")),
            ])
        })
        .collect();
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
    .header(
        Row::new(vec![
            Cell::new("PID"),
            Cell::new("NAME"),
            Cell::new("CPU"),
            Cell::new("MEM"),
            Cell::new("USER"),
        ])
        .style(Style::new().add_modifier(Modifier::BOLD)),
    )
    .row_highlight_style(Style::new().bg(app.theme.selected))
    .highlight_symbol("> ");
    let mut state = TableState::default().with_selected(Some(app.selected));
    state.scroll_down_by(app.scroll as u16);
    frame.render_stateful_widget(table, inner, &mut state);
}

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
    use crate::config::Config;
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
                name: "gpu0".into(),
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
    fn history_graphs_draw_blocks() {
        let mut app = App::new(Config::default());
        for i in 0..40 {
            let mut sample = rich_sample();
            sample.cpu.total = (i as f32) * 2.0;
            sample.mem.used = i as u64;
            app.tick(sample, Duration::from_secs(1));
        }
        let view = screen(&mut app, 100, 30);
        assert!(view.contains('█'), "no graph blocks in:\n{view}");
    }

    #[test]
    fn empty_sections_say_so() {
        let mut app = App::new(Config::default());
        app.tick(Sample::default(), Duration::from_secs(1));
        let view = screen(&mut app, 100, 30);
        assert!(view.contains("no interfaces"));
        assert!(view.contains("no disks"));
    }
}
