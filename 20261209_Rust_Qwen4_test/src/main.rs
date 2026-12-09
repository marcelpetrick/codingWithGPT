// Binary entry point: keep it thin, all logic lives in the library.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later
fn main() -> std::process::ExitCode {
    match rstop::run::run() {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(err) => {
            eprintln!("rstop: {err:#}");
            std::process::ExitCode::FAILURE
        }
    }
}
