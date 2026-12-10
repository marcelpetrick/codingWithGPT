// Binary smoke tests: the shipped executable behaves as documented.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later
use std::process::{Command, Stdio};

fn rstop() -> Command {
    Command::new(env!("CARGO_BIN_EXE_rstop"))
}

#[test]
fn version_and_help_exit_zero() {
    let out = rstop().arg("--version").output().unwrap();
    assert!(out.status.success());
    assert!(String::from_utf8_lossy(&out.stdout).contains("rstop"));
    let out = rstop().arg("--help").output().unwrap();
    assert!(out.status.success());
    assert!(String::from_utf8_lossy(&out.stdout).contains("--selftest"));
}

#[test]
fn selftest_exits_zero() {
    let out = rstop().arg("--selftest").output().unwrap();
    assert!(out.status.success());
    assert!(String::from_utf8_lossy(&out.stdout).contains("cpu:"));
}

#[test]
fn missing_terminal_fails_with_a_message() {
    let out = rstop().stdin(Stdio::null()).output().unwrap();
    assert!(!out.status.success());
    assert!(String::from_utf8_lossy(&out.stderr).contains("needs a terminal"));
}

#[test]
fn unknown_flag_fails() {
    let out = rstop().arg("--bogus").output().unwrap();
    assert!(!out.status.success());
}

#[test]
#[ignore]
fn dump_screen_for_eyes() {
    let mut app = rstop::app::App::new(rstop::config::Config::default());
    app.tz_offset_secs = rstop::system::local_offset_secs();
    app.tick(
        {
            let mut s = rstop::system::Sample::default();
            s.cpu.total = 42.0;
            s.cpu.per_core = (0..20).map(|i| (i * 7) as f32).collect();
            s.mem.total = 32 * 1024;
            s.mem.used = 16 * 1024;
            s.battery_pct = Some(87);
            s
        },
        std::time::Duration::from_secs(1),
    );
    let mut terminal = ratatui::Terminal::new(ratatui::backend::TestBackend::new(120, 30)).unwrap();
    terminal.draw(|f| rstop::ui::render(f, &mut app)).unwrap();
    let buf = terminal.backend().buffer();
    let text: Vec<String> = buf
        .content()
        .chunks(buf.area().width as usize)
        .map(|row| row.iter().map(|c| c.symbol()).collect())
        .collect();
    println!("{}", text.join("\n"));
}
