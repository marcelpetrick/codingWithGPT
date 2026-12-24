// Application state: what the UI shows, and what keys and mouse do.
// All logic lives here so tests can drive it without a terminal.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

use std::collections::VecDeque;
use std::time::Duration;

use crossterm::event::{KeyCode, KeyEvent, MouseEvent, MouseEventKind};

use crate::config::{Config, ProcSort, UPDATE_MS_MAX, UPDATE_MS_MIN};
use crate::system::{ProcSample, Sample};
use crate::theme::{BUILTIN, Theme};

/// Points kept per history graph.
pub const HISTORY_LEN: usize = 240;
/// Rows moved by one PageDown or PageUp.
pub const PAGE: usize = 10;

/// What the app is waiting for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    Normal,
    Search,
    ConfirmKill,
}

/// One row of the process table, with its tree depth.
#[derive(Debug, Clone, PartialEq)]
pub struct Row {
    pub proc: ProcSample,
    pub depth: usize,
}

/// The whole application state.
#[derive(Debug)]
pub struct App {
    pub config: Config,
    pub theme: Theme,
    pub current: Sample,
    pub cpu_hist: VecDeque<u64>,
    pub mem_hist: VecDeque<u64>,
    pub rx_hist: VecDeque<u64>,
    pub tx_hist: VecDeque<u64>,
    pub disk_read_hist: VecDeque<u64>,
    pub disk_write_hist: VecDeque<u64>,
    /// Transfer rates per interface: name, rx bytes/s, tx bytes/s.
    pub net_rates: Vec<(String, f64, f64)>,
    /// IO rates per disk: name, read bytes/s, write bytes/s.
    pub disk_rates: Vec<(String, f64, f64)>,
    pub mode: Mode,
    pub search: String,
    pub sort: ProcSort,
    pub tree: bool,
    pub selected: usize,
    /// First process row visible in the table.
    pub scroll: usize,
    pub view: Vec<Row>,
    pub help: bool,
    pub quit: bool,
    pub interval: Duration,
    /// Seconds between local time and UTC; the status clock adds it.
    pub tz_offset_secs: i64,
    /// Set by the kill key and cleared by any answer other than y. The loop
    /// reads it through `take_confirmed_kill`.
    pub pending_kill: Option<u32>,
}

impl App {
    /// A new app with the config's theme, sort and interval.
    pub fn new(config: Config) -> App {
        let mut theme = Theme::builtin(&config.theme);
        theme.apply_overrides(&config.colors);
        let interval = Duration::from_millis(config.update_ms);
        let sort = config.proc_sort;
        App {
            config,
            theme,
            current: Sample::default(),
            cpu_hist: VecDeque::new(),
            mem_hist: VecDeque::new(),
            rx_hist: VecDeque::new(),
            tx_hist: VecDeque::new(),
            disk_read_hist: VecDeque::new(),
            disk_write_hist: VecDeque::new(),
            net_rates: Vec::new(),
            disk_rates: Vec::new(),
            mode: Mode::Normal,
            search: String::new(),
            sort,
            tree: false,
            selected: 0,
            scroll: 0,
            view: Vec::new(),
            help: false,
            quit: false,
            interval,
            tz_offset_secs: 0,
            pending_kill: None,
        }
    }

    /// Fold one sample into the state: rates, history, view, selection.
    pub fn tick(&mut self, sample: Sample, dt: Duration) {
        let old = std::mem::replace(&mut self.current, sample);
        let secs = dt.as_secs_f64().max(1e-9);
        self.net_rates = net_rates(&old, &self.current, secs);
        self.disk_rates = disk_rates(&old, &self.current, secs);
        push(&mut self.cpu_hist, self.current.cpu.total as u64);
        push(&mut self.mem_hist, self.current.mem.used);
        push(&mut self.rx_hist, rx_total(&self.net_rates) as u64);
        push(&mut self.tx_hist, tx_total(&self.net_rates) as u64);
        push(
            &mut self.disk_read_hist,
            read_total(&self.disk_rates) as u64,
        );
        push(
            &mut self.disk_write_hist,
            write_total(&self.disk_rates) as u64,
        );
        self.rebuild_view();
    }

    /// Filter and sort the process rows, then clamp the selection.
    fn rebuild_view(&mut self) {
        let query = self.search.to_lowercase();
        let mut procs: Vec<ProcSample> = self
            .current
            .procs
            .iter()
            .filter(|p| query.is_empty() || p.name.to_lowercase().contains(&query))
            .cloned()
            .collect();
        match self.sort {
            ProcSort::Cpu => procs.sort_by(|a, b| b.cpu.total_cmp(&a.cpu)),
            ProcSort::Mem => procs.sort_by_key(|p| std::cmp::Reverse(p.mem)),
            ProcSort::Pid => procs.sort_by_key(|p| p.pid),
            ProcSort::Name => procs.sort_by_key(|p| p.name.clone()),
        }
        self.view = if self.tree {
            tree_order(&procs)
        } else {
            procs
                .into_iter()
                .map(|p| Row { proc: p, depth: 0 })
                .collect()
        };
        if self.view.is_empty() {
            self.selected = 0;
        } else {
            self.selected = self.selected.min(self.view.len() - 1);
        }
    }

    /// Apply one key press.
    pub fn handle_key(&mut self, key: KeyEvent) {
        match self.mode {
            Mode::Search => self.search_key(key),
            Mode::ConfirmKill => self.confirm_key(key),
            Mode::Normal => self.normal_key(key),
        }
        if !self.view.is_empty() {
            self.selected = self.selected.min(self.view.len() - 1);
        }
    }

    fn search_key(&mut self, key: KeyEvent) {
        match key.code {
            KeyCode::Char(c) => self.search.push(c),
            KeyCode::Backspace => {
                self.search.pop();
            }
            KeyCode::Enter => self.mode = Mode::Normal,
            KeyCode::Esc => {
                self.search.clear();
                self.mode = Mode::Normal;
            }
            _ => {}
        }
        self.rebuild_view();
    }

    fn confirm_key(&mut self, key: KeyEvent) {
        match key.code {
            KeyCode::Char('y') | KeyCode::Char('Y') => {}
            _ => {
                self.pending_kill = None;
                self.mode = Mode::Normal;
            }
        }
        if key.code == KeyCode::Char('y') || key.code == KeyCode::Char('Y') {
            self.mode = Mode::Normal;
        }
    }

    /// The pid to kill now. None while the y/n question is still open.
    pub fn take_confirmed_kill(&mut self) -> Option<u32> {
        if self.mode == Mode::ConfirmKill {
            return None;
        }
        self.pending_kill.take()
    }

    fn normal_key(&mut self, key: KeyEvent) {
        match (key.code, key.modifiers) {
            (KeyCode::Char('q'), _) | (KeyCode::Esc, _) => self.quit = true,
            (KeyCode::Char('c'), _) => self.cycle_theme(),
            (KeyCode::Char('m'), _) => {
                self.sort = self.sort.cycle();
                self.rebuild_view();
            }
            (KeyCode::Char('t'), _) => {
                self.tree = !self.tree;
                self.rebuild_view();
            }
            (KeyCode::Char('/'), _) => {
                self.mode = Mode::Search;
                self.search.clear();
                self.rebuild_view();
            }
            (KeyCode::Char('d'), _) | (KeyCode::F(9), _) => {
                if let Some(row) = self.view.get(self.selected) {
                    self.pending_kill = Some(row.proc.pid);
                    self.mode = Mode::ConfirmKill;
                }
            }
            (KeyCode::Char('?'), _) | (KeyCode::Char('h'), _) => self.help = !self.help,
            (KeyCode::Char('j'), _) | (KeyCode::Down, _) => self.move_sel(1),
            (KeyCode::Char('k'), _) | (KeyCode::Up, _) => self.move_sel(-1),
            (KeyCode::PageDown, _) => self.move_sel(PAGE as isize),
            (KeyCode::PageUp, _) => self.move_sel(-(PAGE as isize)),
            (KeyCode::Char('g'), _) => self.selected = 0,
            (KeyCode::Char('G'), _) => {
                if !self.view.is_empty() {
                    self.selected = self.view.len() - 1;
                }
            }
            (KeyCode::Char('+') | KeyCode::Char('='), _) => self.faster(true),
            (KeyCode::Char('-'), _) => self.faster(false),
            _ => {}
        }
    }

    /// Apply one mouse event: the wheel moves the selection.
    pub fn handle_mouse(&mut self, mouse: MouseEvent) {
        match mouse.kind {
            MouseEventKind::ScrollUp => self.move_sel(-3),
            MouseEventKind::ScrollDown => self.move_sel(3),
            _ => {}
        }
    }

    fn move_sel(&mut self, delta: isize) {
        if self.view.is_empty() {
            self.selected = 0;
            return;
        }
        let last = self.view.len() as isize - 1;
        let next = (self.selected as isize + delta).clamp(0, last);
        self.selected = next as usize;
    }

    /// Make the refresh faster (+) or slower (-), inside the config bounds.
    fn faster(&mut self, faster: bool) {
        let millis = self.interval.as_millis() as u64;
        let next = if faster {
            (millis as f64 * 0.8).max(UPDATE_MS_MIN as f64) as u64
        } else {
            (millis as f64 * 1.25).min(UPDATE_MS_MAX as f64) as u64
        };
        self.interval = Duration::from_millis(next.clamp(UPDATE_MS_MIN, UPDATE_MS_MAX));
    }

    /// Step to the next built-in theme, keeping the color overrides.
    fn cycle_theme(&mut self) {
        let index = BUILTIN
            .iter()
            .position(|name| *name == self.theme.name)
            .unwrap_or(0);
        let next = BUILTIN[(index + 1) % BUILTIN.len()];
        let mut theme = Theme::builtin(next);
        theme.apply_overrides(&self.config.colors);
        self.theme = theme;
    }
}

/// Per-interface transfer rates: name, rx bytes/s, tx bytes/s.
/// An interface missing from the old sample counts from zero.
fn net_rates(old: &Sample, current: &Sample, secs: f64) -> Vec<(String, f64, f64)> {
    current
        .net
        .iter()
        .map(|iface| {
            let prev = old
                .net
                .iter()
                .find(|p| p.name == iface.name)
                .map(|p| (p.rx, p.tx))
                .unwrap_or((0, 0));
            (
                iface.name.clone(),
                iface.rx.saturating_sub(prev.0) as f64 / secs,
                iface.tx.saturating_sub(prev.1) as f64 / secs,
            )
        })
        .collect()
}

/// Per-disk IO rates: name, read bytes/s, write bytes/s.
fn disk_rates(old: &Sample, current: &Sample, secs: f64) -> Vec<(String, f64, f64)> {
    current
        .disks
        .iter()
        .map(|disk| {
            let prev = old
                .disks
                .iter()
                .find(|p| p.name == disk.name)
                .map(|p| (p.read, p.write))
                .unwrap_or((0, 0));
            (
                disk.name.clone(),
                disk.read.saturating_sub(prev.0) as f64 / secs,
                disk.write.saturating_sub(prev.1) as f64 / secs,
            )
        })
        .collect()
}

fn push(history: &mut VecDeque<u64>, value: u64) {
    history.push_back(value);
    while history.len() > HISTORY_LEN {
        history.pop_front();
    }
}

fn rx_total(rates: &[(String, f64, f64)]) -> f64 {
    rates.iter().map(|(_, rx, _)| *rx).sum()
}

fn tx_total(rates: &[(String, f64, f64)]) -> f64 {
    rates.iter().map(|(_, _, tx)| *tx).sum()
}

fn read_total(rates: &[(String, f64, f64)]) -> f64 {
    rates.iter().map(|(_, read, _)| *read).sum()
}

fn write_total(rates: &[(String, f64, f64)]) -> f64 {
    rates.iter().map(|(_, _, write)| *write).sum()
}

/// Order rows parent-first with a depth per row; orphans and cycles stay safe.
fn tree_order(procs: &[ProcSample]) -> Vec<Row> {
    let mut children: std::collections::BTreeMap<u32, Vec<usize>> =
        std::collections::BTreeMap::new();
    let mut pids: std::collections::BTreeMap<u32, usize> = std::collections::BTreeMap::new();
    for (index, proc) in procs.iter().enumerate() {
        pids.insert(proc.pid, index);
        if let Some(ppid) = proc.ppid {
            children.entry(ppid).or_default().push(index);
        }
    }
    let mut roots: Vec<usize> = procs
        .iter()
        .enumerate()
        .filter(|(_, proc)| match proc.ppid {
            Some(ppid) => !pids.contains_key(&ppid),
            None => true,
        })
        .map(|(index, _)| index)
        .collect();
    roots.sort();
    let mut out = Vec::with_capacity(procs.len());
    let mut seen = vec![false; procs.len()];
    for root in roots {
        let mut stack = vec![(root, 0usize)];
        while let Some((index, depth)) = stack.pop() {
            if seen[index] {
                continue;
            }
            seen[index] = true;
            out.push(Row {
                proc: procs[index].clone(),
                depth,
            });
            if let Some(kids) = children.get(&procs[index].pid) {
                let mut kids = kids.clone();
                kids.sort_by(|a, b| procs[*b].cpu.total_cmp(&procs[*a].cpu));
                for kid in kids.into_iter().rev() {
                    stack.push((kid, depth + 1));
                }
            }
        }
    }
    // Rows whose parent chain never reached a root (a cycle) join at the end.
    for (index, proc) in procs.iter().enumerate() {
        if !seen[index] {
            seen[index] = true;
            out.push(Row {
                proc: proc.clone(),
                depth: 0,
            });
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::system::{NetIface, ProcSample as P};

    fn proc(pid: u32, name: &str, cpu: f32, mem: u64, ppid: Option<u32>) -> P {
        P {
            pid,
            name: name.into(),
            cpu,
            mem,
            vmem: 0,
            ppid,
            user: None,
        }
    }

    fn sample_with(procs: Vec<P>) -> Sample {
        Sample {
            procs,
            ..Sample::default()
        }
    }

    #[test]
    fn sort_cycles_and_orders() {
        let mut app = App::new(Config::default());
        let sample = sample_with(vec![
            proc(1, "alpha", 1.0, 10, None),
            proc(2, "beta", 9.0, 90, None),
            proc(3, "gamma", 5.0, 50, None),
        ]);
        app.tick(sample.clone(), Duration::from_secs(1));
        assert_eq!(
            app.view.iter().map(|r| r.proc.pid).collect::<Vec<_>>(),
            vec![2, 3, 1]
        );
        app.sort = ProcSort::Mem;
        app.tick(sample.clone(), Duration::from_secs(1));
        assert_eq!(
            app.view.iter().map(|r| r.proc.pid).collect::<Vec<_>>(),
            vec![2, 3, 1]
        );
        app.sort = ProcSort::Pid;
        app.tick(sample.clone(), Duration::from_secs(1));
        assert_eq!(
            app.view.iter().map(|r| r.proc.pid).collect::<Vec<_>>(),
            vec![1, 2, 3]
        );
        app.sort = ProcSort::Name;
        app.tick(sample.clone(), Duration::from_secs(1));
        assert_eq!(
            app.view
                .iter()
                .map(|r| r.proc.name.clone())
                .collect::<Vec<_>>(),
            vec!["alpha", "beta", "gamma"]
        );
        assert_eq!(app.sort.cycle(), ProcSort::Cpu, "Name cycles back to Cpu");
    }

    fn key(code: KeyCode) -> KeyEvent {
        KeyEvent::new(code, crossterm::event::KeyModifiers::NONE)
    }

    fn mouse(kind: MouseEventKind) -> MouseEvent {
        MouseEvent {
            kind,
            column: 0,
            row: 0,
            modifiers: crossterm::event::KeyModifiers::NONE,
        }
    }

    #[test]
    fn search_filters_and_esc_clears() {
        let mut app = App::new(Config::default());
        app.tick(
            sample_with(vec![
                proc(1, "alpha", 1.0, 0, None),
                proc(2, "beta", 1.0, 0, None),
            ]),
            Duration::from_secs(1),
        );
        app.mode = Mode::Search;
        app.handle_key(key(KeyCode::Char('b')));
        assert_eq!(app.view.len(), 1);
        assert_eq!(app.view[0].proc.name, "beta");
        app.handle_key(key(KeyCode::Backspace));
        assert_eq!(app.view.len(), 2);
        app.handle_key(key(KeyCode::Char('l')));
        app.handle_key(key(KeyCode::Enter));
        assert_eq!(app.mode, Mode::Normal);
        assert_eq!(app.view.len(), 1);
        app.handle_key(key(KeyCode::Esc));
        assert!(app.quit);
    }

    #[test]
    fn quit_keys_and_help() {
        let mut app = App::new(Config::default());
        app.handle_key(key(KeyCode::Char('q')));
        assert!(app.quit);
        let mut app = App::new(Config::default());
        app.handle_key(key(KeyCode::Esc));
        assert!(app.quit);
        app.handle_key(key(KeyCode::Char('?')));
        assert!(app.help);
        app.handle_key(key(KeyCode::Char('h')));
        assert!(!app.help);
    }

    #[test]
    fn navigation_keys_move_selection() {
        let mut app = App::new(Config::default());
        let procs: Vec<P> = (0..50).map(|i| proc(i, "p", 1.0, 0, None)).collect();
        app.tick(sample_with(procs), Duration::from_secs(1));
        app.handle_key(key(KeyCode::Down));
        assert_eq!(app.selected, 1);
        app.handle_key(key(KeyCode::Char('j')));
        assert_eq!(app.selected, 2);
        app.handle_key(key(KeyCode::Up));
        assert_eq!(app.selected, 1);
        app.handle_key(key(KeyCode::PageDown));
        assert_eq!(app.selected, 1 + PAGE);
        app.handle_key(key(KeyCode::PageUp));
        assert_eq!(app.selected, 1);
        app.handle_key(key(KeyCode::Char('G')));
        assert_eq!(app.selected, 49);
        app.handle_key(key(KeyCode::Char('g')));
        assert_eq!(app.selected, 0);
        app.handle_key(key(KeyCode::Up));
        assert_eq!(app.selected, 0, "clamped at the top");
        app.handle_mouse(mouse(MouseEventKind::ScrollDown));
        assert_eq!(app.selected, 3);
        app.handle_mouse(mouse(MouseEventKind::ScrollUp));
        assert_eq!(app.selected, 0);
        app.handle_mouse(mouse(MouseEventKind::Moved));
        assert_eq!(app.selected, 0, "other mouse events do nothing");
    }

    #[test]
    fn empty_view_keeps_selection_zero() {
        let mut app = App::new(Config::default());
        app.tick(sample_with(vec![]), Duration::from_secs(1));
        app.handle_key(key(KeyCode::Down));
        assert_eq!(app.selected, 0);
        assert!(app.view.is_empty());
    }

    #[test]
    fn kill_confirm_y_kills_n_cancels() {
        let mut app = App::new(Config::default());
        app.tick(
            sample_with(vec![proc(7, "alpha", 1.0, 0, None)]),
            Duration::from_secs(1),
        );
        app.handle_key(key(KeyCode::Char('d')));
        assert_eq!(app.mode, Mode::ConfirmKill);
        assert_eq!(app.pending_kill, Some(7));
        app.handle_key(key(KeyCode::Char('n')));
        assert_eq!(app.mode, Mode::Normal);
        assert_eq!(app.pending_kill, None);
        app.handle_key(key(KeyCode::F(9)));
        assert_eq!(app.mode, Mode::ConfirmKill);
        app.handle_key(key(KeyCode::Char('y')));
        assert_eq!(app.mode, Mode::Normal);
        assert_eq!(app.pending_kill, Some(7));
    }

    #[test]
    fn interval_starts_at_the_configured_value() {
        let config = Config {
            update_ms: 250,
            ..Config::default()
        };
        let app = App::new(config);
        assert_eq!(app.interval, Duration::from_millis(250));
    }

    #[test]
    fn normal_mode_keys_drive_the_state() {
        let mut app = App::new(Config::default());
        let mut sample = sample_with(vec![]);
        let mut victim = crate::system::fake::proc_row(7, "alpha", 1.0, 0);
        victim.ppid = Some(7);
        sample.procs.push(victim);
        app.tick(sample, Duration::from_secs(1));
        for code in [
            KeyCode::Char('m'),
            KeyCode::Char('t'),
            KeyCode::PageUp,
            KeyCode::PageDown,
            KeyCode::Char('g'),
            KeyCode::Char('G'),
            KeyCode::Char('+'),
            KeyCode::Char('-'),
        ] {
            app.handle_key(key(code));
        }
        // Search mode: characters build the query, Enter keeps, Esc clears.
        app.handle_key(key(KeyCode::Char('/')));
        assert_eq!(app.mode, Mode::Search);
        app.handle_key(key(KeyCode::Char('a')));
        app.handle_key(key(KeyCode::Enter));
        assert_eq!(app.mode, Mode::Normal);
        app.handle_key(key(KeyCode::Char('/')));
        app.handle_key(key(KeyCode::Char('z')));
        app.handle_key(key(KeyCode::Esc));
        assert!(app.search.is_empty());
        // Kill confirm: n cancels.
        app.handle_key(key(KeyCode::Char('d')));
        assert_eq!(app.mode, Mode::ConfirmKill);
        app.handle_key(key(KeyCode::Char('n')));
        assert_eq!(app.mode, Mode::Normal);
    }

    #[test]
    fn tree_order_survives_parent_cycles() {
        let mut a = crate::system::fake::proc_row(1, "a", 0.0, 0);
        let mut b = crate::system::fake::proc_row(2, "b", 0.0, 0);
        a.ppid = Some(2);
        b.ppid = Some(1);
        let rows = tree_order(&[a, b]);
        assert_eq!(rows.len(), 2);
    }

    #[test]
    fn sort_starts_at_the_configured_value() {
        let config = Config {
            proc_sort: ProcSort::Name,
            ..Config::default()
        };
        let app = App::new(config);
        assert_eq!(app.sort, ProcSort::Name);
    }

    #[test]
    fn interval_keys_stay_in_bounds() {
        let mut app = App::new(Config::default());
        app.interval = Duration::from_millis(1_000);
        for _ in 0..40 {
            app.handle_key(key(KeyCode::Char('-')));
        }
        assert_eq!(app.interval.as_millis() as u64, UPDATE_MS_MAX);
        for _ in 0..60 {
            app.handle_key(key(KeyCode::Char('+')));
        }
        assert_eq!(app.interval.as_millis() as u64, UPDATE_MS_MIN);
    }

    #[test]
    fn theme_cycles_through_builtin() {
        let mut app = App::new(Config::default());
        assert_eq!(app.theme.name, "default");
        for expected in ["btop", "dracula", "tokyo-night", "nord", "ocean", "mono"] {
            app.handle_key(key(KeyCode::Char('c')));
            assert_eq!(app.theme.name, expected);
        }
        app.handle_key(key(KeyCode::Char('c')));
        assert_eq!(app.theme.name, "default");
    }

    #[test]
    fn tick_computes_rates_and_caps_history() {
        let mut app = App::new(Config::default());
        let mut first = sample_with(vec![]);
        first.net = vec![NetIface {
            name: "eth0".into(),
            rx: 0,
            tx: 0,
        }];
        first.disks = vec![crate::system::DiskSample {
            name: "sda".into(),
            mount: "/".into(),
            total: 0,
            available: 0,
            read: 0,
            write: 0,
        }];
        app.tick(first, Duration::from_secs(1));
        assert!(app.net_rates.is_empty() || app.net_rates[0].1 == 0.0);
        let mut second = sample_with(vec![]);
        second.net = vec![NetIface {
            name: "eth0".into(),
            rx: 1024,
            tx: 512,
        }];
        second.disks = vec![crate::system::DiskSample {
            name: "sda".into(),
            mount: "/".into(),
            total: 0,
            available: 0,
            read: 2048,
            write: 0,
        }];
        app.tick(second, Duration::from_secs(2));
        assert_eq!(app.net_rates, vec![("eth0".to_string(), 512.0, 256.0)]);
        assert_eq!(app.disk_rates, vec![("sda".to_string(), 1024.0, 0.0)]);
        assert_eq!(app.cpu_hist.len(), 2);
        for _ in 0..HISTORY_LEN + 50 {
            app.tick(Sample::default(), Duration::from_secs(1));
        }
        assert_eq!(app.cpu_hist.len(), HISTORY_LEN);
        assert_eq!(app.rx_hist.len(), HISTORY_LEN);
    }

    #[test]
    fn tree_order_puts_parents_first() {
        let procs = vec![
            proc(1, "init", 1.0, 0, None),
            proc(2, "shell", 5.0, 0, Some(1)),
            proc(3, "job", 9.0, 0, Some(2)),
            proc(4, "orphan", 1.0, 0, Some(99)),
            proc(5, "cycle-a", 1.0, 0, Some(6)),
            proc(6, "cycle-b", 1.0, 0, Some(5)),
        ];
        let rows = tree_order(&procs);
        let order: Vec<u32> = rows.iter().map(|r| r.proc.pid).collect();
        assert_eq!(order, vec![1, 2, 3, 4, 5, 6], "parents first, cycles kept");
        assert_eq!(rows[0].depth, 0);
        assert_eq!(rows[1].depth, 1, "shell is a child of init");
        assert_eq!(rows[2].depth, 2, "job is a child of shell");
        assert_eq!(rows[3].depth, 0, "the orphan is a root");
    }

    #[test]
    fn tree_flag_orders_the_view() {
        let mut app = App::new(Config::default());
        app.tree = true;
        app.tick(
            sample_with(vec![
                proc(2, "shell", 1.0, 0, Some(1)),
                proc(1, "init", 1.0, 0, None),
                proc(3, "job", 1.0, 0, Some(2)),
            ]),
            Duration::from_secs(1),
        );
        assert_eq!(
            app.view.iter().map(|r| r.proc.pid).collect::<Vec<_>>(),
            vec![1, 2, 3]
        );
        assert_eq!(app.view[2].depth, 2);
    }

    #[test]
    fn confirm_accepts_uppercase_y() {
        let mut app = App::new(Config::default());
        app.tick(
            sample_with(vec![proc(7, "alpha", 1.0, 0, None)]),
            Duration::from_secs(1),
        );
        app.handle_key(key(KeyCode::Char('d')));
        app.handle_key(key(KeyCode::Char('Y')));
        assert_eq!(app.mode, Mode::Normal);
        assert_eq!(app.pending_kill, Some(7));
    }

    #[test]
    fn kill_key_with_empty_view_stays_normal() {
        let mut app = App::new(Config::default());
        app.tick(sample_with(vec![]), Duration::from_secs(1));
        app.handle_key(key(KeyCode::Char('d')));
        assert_eq!(app.mode, Mode::Normal);
        assert_eq!(app.pending_kill, None);
        // Navigation keys on an empty view stay at zero.
        app.handle_key(key(KeyCode::Char('G')));
        app.handle_key(key(KeyCode::PageDown));
        assert_eq!(app.selected, 0);
    }

    #[test]
    fn keys_m_t_help_search_and_kill_drive_state() {
        let mut app = App::new(Config::default());
        let sample = sample_with(vec![proc(1, "a", 1.0, 1, None), proc(2, "b", 9.0, 9, None)]);
        app.tick(sample, Duration::from_secs(1));
        assert_eq!(app.sort, ProcSort::Cpu);
        app.handle_key(key(KeyCode::Char('m')));
        assert_eq!(app.sort, ProcSort::Mem);
        app.handle_key(key(KeyCode::Char('t')));
        assert!(app.tree);
        app.handle_key(key(KeyCode::Char('t')));
        assert!(!app.tree);
        app.handle_key(key(KeyCode::Char('?')));
        assert!(app.help);
        app.handle_key(key(KeyCode::Char('d')));
        assert_eq!(app.mode, Mode::ConfirmKill);
        assert_eq!(app.pending_kill, Some(2));
        app.handle_key(key(KeyCode::Char('n')));
        assert_eq!(app.mode, Mode::Normal);
        assert_eq!(app.pending_kill, None);
    }

    #[test]
    fn search_clamps_the_selection() {
        let mut app = App::new(Config::default());
        let sample = sample_with(vec![
            proc(1, "alpha", 1.0, 1, None),
            proc(2, "beta", 2.0, 2, None),
            proc(3, "gamma", 3.0, 3, None),
        ]);
        app.tick(sample, Duration::from_secs(1));
        app.selected = 2;
        app.handle_key(key(KeyCode::Char('/')));
        for c in "gam".chars() {
            app.handle_key(key(KeyCode::Char(c)));
        }
        assert_eq!(app.view.len(), 1);
        // The view shrank to one row, so the selection must fall back to zero.
        assert_eq!(app.selected, 0);
    }

    #[test]
    fn speed_keys_shrink_and_grow_the_interval() {
        let mut app = App::new(Config::default());
        let start = app.interval;
        app.handle_key(key(KeyCode::Char('+')));
        assert!(app.interval < start, "'+' makes the refresh faster");
        for _ in 0..40 {
            app.handle_key(key(KeyCode::Char('+')));
        }
        assert_eq!(app.interval, Duration::from_millis(UPDATE_MS_MIN));
        for _ in 0..80 {
            app.handle_key(key(KeyCode::Char('-')));
        }
        assert_eq!(app.interval, Duration::from_millis(UPDATE_MS_MAX));
    }

    #[test]
    fn move_sel_walks_and_clamps_at_both_ends() {
        let mut app = App::new(Config::default());
        let sample = sample_with(vec![
            proc(1, "a", 1.0, 1, None),
            proc(2, "b", 2.0, 2, None),
            proc(3, "c", 3.0, 3, None),
        ]);
        app.tick(sample, Duration::from_secs(1));
        for _ in 0..3 {
            app.handle_key(key(KeyCode::Char('j')));
        }
        // Three steps down on a three-row view clamp to the last row.
        assert_eq!(app.selected, 2);
        for _ in 0..10 {
            app.handle_key(key(KeyCode::Char('k')));
        }
        assert_eq!(app.selected, 0);
    }

    #[test]
    fn rates_are_the_difference_between_two_ticks() {
        use crate::system::DiskSample;
        let mut app = App::new(Config::default());
        let mut first = sample_with(vec![]);
        first.net = vec![
            NetIface {
                name: "eth0".into(),
                rx: 100,
                tx: 0,
            },
            NetIface {
                name: "wlan0".into(),
                rx: 0,
                tx: 50,
            },
        ];
        first.disks = vec![DiskSample {
            name: "sda".into(),
            mount: "/".into(),
            total: 0,
            available: 0,
            read: 0,
            write: 0,
        }];
        app.tick(first.clone(), Duration::from_secs(1));
        let mut second = first;
        second.net[0].rx = 300;
        second.disks[0].read = 1024;
        app.tick(second, Duration::from_secs(1));
        let eth = app.net_rates.iter().find(|(n, _, _)| n == "eth0").unwrap();
        assert_eq!(eth.1, 200.0);
        let wlan = app.net_rates.iter().find(|(n, _, _)| n == "wlan0").unwrap();
        assert_eq!(wlan.1, 0.0);
        let sda = app.disk_rates.iter().find(|(n, _, _)| n == "sda").unwrap();
        assert_eq!(sda.1, 1024.0);
        assert_eq!(app.rx_hist.back(), Some(&200));
    }

    /// Two disks, non-zero tx and a 2 s interval: pins the `==` name lookup,
    /// the `/ secs` division and the three sum functions with exact values.
    #[test]
    fn rates_divide_by_the_interval_and_totals_sum_the_rows() {
        use crate::system::DiskSample;
        let mut app = App::new(Config::default());
        let mut first = sample_with(vec![]);
        first.net = vec![
            NetIface {
                name: "eth0".into(),
                rx: 100,
                tx: 10,
            },
            NetIface {
                name: "wlan0".into(),
                rx: 0,
                tx: 50,
            },
        ];
        first.disks = vec![
            DiskSample {
                name: "sda".into(),
                mount: "/".into(),
                total: 0,
                available: 0,
                read: 0,
                write: 0,
            },
            DiskSample {
                name: "sdb".into(),
                mount: "/data".into(),
                total: 0,
                available: 0,
                read: 10,
                write: 20,
            },
        ];
        app.tick(first.clone(), Duration::from_secs(1));
        let mut second = first;
        second.net[0].rx = 300;
        second.net[0].tx = 74;
        second.disks[0].read = 1024;
        second.disks[0].write = 512;
        second.disks[1].read = 74;
        second.disks[1].write = 148;
        app.tick(second, Duration::from_secs(2));
        let sda = app.disk_rates.iter().find(|(n, _, _)| n == "sda").unwrap();
        assert_eq!(sda.1, 512.0);
        assert_eq!(sda.2, 256.0);
        let sdb = app.disk_rates.iter().find(|(n, _, _)| n == "sdb").unwrap();
        assert_eq!(sdb.1, 32.0);
        assert_eq!(sdb.2, 64.0);
        assert_eq!(app.rx_hist.back(), Some(&100));
        assert_eq!(app.tx_hist.back(), Some(&32));
        assert_eq!(app.disk_read_hist.back(), Some(&544));
        assert_eq!(app.disk_write_hist.back(), Some(&320));
    }

    #[test]
    fn unknown_keys_change_nothing_in_both_modes() {
        let mut app = App::new(Config::default());
        app.mode = Mode::Search;
        app.handle_key(key(KeyCode::F(5)));
        assert_eq!(app.mode, Mode::Search);
        assert!(app.search.is_empty());
        app.mode = Mode::Normal;
        app.handle_key(key(KeyCode::F(5)));
        assert_eq!(app.mode, Mode::Normal);
    }

    #[test]
    fn tree_order_survives_duplicate_pids_and_a_cycle() {
        // Two rows share one pid: the walk must not hang or drop a row.
        let dup = vec![
            proc(7, "a", 1.0, 0, None),
            proc(7, "b", 1.0, 0, None),
            proc(8, "c", 1.0, 0, Some(7)),
        ];
        assert_eq!(tree_order(&dup).len(), 3);
        // A parent cycle has no root: both rows join at the end.
        let cycle = vec![proc(1, "x", 1.0, 0, Some(2)), proc(2, "y", 1.0, 0, Some(1))];
        assert_eq!(tree_order(&cycle).len(), 2);
    }
}
