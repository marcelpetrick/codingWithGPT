// Configuration: one TOML file in the XDG config directory.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

/// The lowest and highest refresh interval, in milliseconds.
pub const UPDATE_MS_MIN: u64 = 50;
pub const UPDATE_MS_MAX: u64 = 60_000;

/// How the process table sorts.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ProcSort {
    /// Highest CPU first.
    #[default]
    Cpu,
    /// Highest memory first.
    Mem,
    /// Lowest PID first.
    Pid,
    /// Name, A to Z.
    Name,
}

impl ProcSort {
    /// The next sort key in cycle order.
    pub fn cycle(self) -> Self {
        match self {
            ProcSort::Cpu => ProcSort::Mem,
            ProcSort::Mem => ProcSort::Pid,
            ProcSort::Pid => ProcSort::Name,
            ProcSort::Name => ProcSort::Cpu,
        }
    }

    /// The column title for this sort key.
    pub fn label(self) -> &'static str {
        match self {
            ProcSort::Cpu => "CPU",
            ProcSort::Mem => "MEM",
            ProcSort::Pid => "PID",
            ProcSort::Name => "NAME",
        }
    }

    /// The direction arrow for this sort key: down for the highest-first
    /// keys, up for the lowest-first keys.
    pub fn arrow(self) -> &'static str {
        match self {
            ProcSort::Cpu | ProcSort::Mem => "↓",
            ProcSort::Pid | ProcSort::Name => "↑",
        }
    }
}

/// All settings, with defaults for every field.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, default)]
pub struct Config {
    /// Refresh interval in milliseconds, clamped to 50..=60000.
    pub update_ms: u64,
    /// Show the GPU box when a GPU is found.
    pub show_gpu: bool,
    /// Show the network box.
    pub show_network: bool,
    /// Show the disk box.
    pub show_disk: bool,
    /// Initial sort key of the process table.
    pub proc_sort: ProcSort,
    /// Built-in theme name, or "default".
    pub theme: String,
    /// Optional color overrides by semantic name, "#rrggbb" or a simple name.
    #[serde(default)]
    pub colors: BTreeMap<String, String>,
}

impl Default for Config {
    fn default() -> Self {
        Config {
            update_ms: 1_000,
            show_gpu: true,
            show_network: true,
            show_disk: true,
            proc_sort: ProcSort::Cpu,
            theme: "default".into(),
            colors: BTreeMap::new(),
        }
    }
}

impl Config {
    /// Load the config from `path`, or from the default XDG path when None.
    /// A missing file gives the defaults. Bad content is an error.
    pub fn load(path: Option<&Path>) -> anyhow::Result<Config> {
        let path = match path {
            Some(p) => p.to_path_buf(),
            None => match default_path() {
                Some(p) => p,
                None => return Ok(Config::default()),
            },
        };
        let text = match std::fs::read_to_string(&path) {
            Ok(text) => text,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Config::default()),
            Err(err) => return Err(err.into()),
        };
        let mut config: Config = toml::from_str(&text)?;
        config.update_ms = config.update_ms.clamp(UPDATE_MS_MIN, UPDATE_MS_MAX);
        Ok(config)
    }
}

/// The default config path: $XDG_CONFIG_HOME/rstop/config.toml or
/// $HOME/.config/rstop/config.toml. None when neither env var is set.
pub fn default_path() -> Option<PathBuf> {
    let dir = std::env::var_os("XDG_CONFIG_HOME")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var_os("HOME")
                .filter(|v| !v.is_empty())
                .map(|home| PathBuf::from(home).join(".config"))
        })?;
    Some(dir.join("rstop").join("config.toml"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_is_sane() {
        let config = Config::default();
        assert_eq!(config.update_ms, 1_000);
        assert_eq!(config.proc_sort, ProcSort::Cpu);
        assert_eq!(config.theme, "default");
        assert!(config.show_disk && config.show_network && config.show_gpu);
    }

    #[test]
    fn load_missing_file_gives_defaults() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("nope.toml");
        let config = Config::load(Some(&missing)).unwrap();
        assert_eq!(config, Config::default());
    }

    #[test]
    fn load_reads_and_clamps() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.toml");
        std::fs::write(
            &path,
            "update_ms = 1\nshow_gpu = false\nproc_sort = \"name\"\ntheme = \"mono\"\n\
             [colors]\naccent = \"#010203\"\n",
        )
        .unwrap();
        let config = Config::load(Some(&path)).unwrap();
        assert_eq!(config.update_ms, UPDATE_MS_MIN);
        assert!(!config.show_gpu);
        assert_eq!(config.proc_sort, ProcSort::Name);
        assert_eq!(config.theme, "mono");
        assert_eq!(
            config.colors.get("accent").map(String::as_str),
            Some("#010203")
        );
    }

    #[test]
    fn load_rejects_unknown_fields() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.toml");
        std::fs::write(&path, "update_ms = 500\nbogus = true\n").unwrap();
        assert!(Config::load(Some(&path)).is_err());
    }

    #[test]
    fn load_rejects_bad_toml() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.toml");
        std::fs::write(&path, "update_ms = ").unwrap();
        assert!(Config::load(Some(&path)).is_err());
    }

    #[test]
    fn cycle_and_label_cover_all_keys() {
        let mut seen = Vec::new();
        let mut key = ProcSort::Cpu;
        for _ in 0..4 {
            seen.push(key.label());
            key = key.cycle();
        }
        assert_eq!(seen, ["CPU", "MEM", "PID", "NAME"]);
        assert_eq!(key, ProcSort::Cpu);
    }

    #[test]
    fn arrows_match_sort_direction() {
        assert_eq!(ProcSort::Cpu.arrow(), "↓");
        assert_eq!(ProcSort::Mem.arrow(), "↓");
        assert_eq!(ProcSort::Pid.arrow(), "↑");
        assert_eq!(ProcSort::Name.arrow(), "↑");
    }

    #[test]
    fn default_path_uses_env() {
        // Env vars are process-wide; this test only checks the shape.
        // edition 2024 makes env writes unsafe; no other test reads these vars.
        unsafe { std::env::set_var("XDG_CONFIG_HOME", "/tmp/xdg") };
        let path = default_path().unwrap();
        assert!(path.ends_with("rstop/config.toml"));
        unsafe { std::env::set_var("XDG_CONFIG_HOME", "") };
        unsafe { std::env::set_var("HOME", "/tmp/home") };
        let path = default_path().unwrap();
        assert_eq!(
            path,
            std::path::PathBuf::from("/tmp/home/.config/rstop/config.toml")
        );
        unsafe { std::env::remove_var("XDG_CONFIG_HOME") };
        unsafe { std::env::remove_var("HOME") };
        // Both unset: there is no config path, and load(None) gives the defaults.
        assert!(default_path().is_none());
        assert_eq!(Config::load(None).unwrap(), Config::default());
    }

    #[test]
    fn load_rejects_a_directory() {
        let dir = tempfile::tempdir().unwrap();
        assert!(Config::load(Some(dir.path())).is_err());
    }
}
