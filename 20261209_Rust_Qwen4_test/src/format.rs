// Human-readable formatting: sizes, rates, percentages, times, names.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

const UNITS: [&str; 6] = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];

/// Bytes as a binary-unit string, for example "1.50 GiB".
pub fn bytes(n: u64) -> String {
    let mut value = n as f64;
    let mut unit = 0;
    while value >= 1024.0 && unit + 1 < UNITS.len() {
        value /= 1024.0;
        unit += 1;
    }
    if unit == 0 {
        format!("{n} B")
    } else {
        format!("{value:.2} {}", UNITS[unit])
    }
}

/// A transfer rate as "1.23 MiB/s". Negative input clamps to zero.
pub fn rate(bytes_per_second: f64) -> String {
    format!("{}/s", bytes(bytes_per_second.max(0.0) as u64))
}

/// A percentage with one decimal, clamped to 0..=100.
pub fn percent(value: f64) -> String {
    format!("{:.1}%", value.clamp(0.0, 100.0))
}

/// Clock speed as "2.40 GHz" or "800 MHz".
pub fn mhz(value: f64) -> String {
    if value >= 1000.0 {
        format!("{:.2} GHz", value / 1000.0)
    } else {
        format!("{value:.0} MHz")
    }
}

/// Seconds as "02:03:04", or "3d 02:03:04" when at least one day passed.
pub fn uptime(secs: u64) -> String {
    let days = secs / 86_400;
    let hours = (secs % 86_400) / 3_600;
    let minutes = (secs % 3_600) / 60;
    let secs = secs % 60;
    if days > 0 {
        format!("{days}d {hours:02}:{minutes:02}:{secs:02}")
    } else {
        format!("{hours:02}:{minutes:02}:{secs:02}")
    }
}

/// Seconds since the epoch as a local clock string "HH:MM:SS".
/// `offset_secs` moves UTC to local time; negative offsets work too.
pub fn clock(unix_secs: u64, offset_secs: i64) -> String {
    let local = i64::try_from(unix_secs).unwrap_or(i64::MAX) + offset_secs;
    let secs = local.rem_euclid(86_400) as u64;
    format!(
        "{:02}:{:02}:{:02}",
        secs / 3_600,
        (secs % 3_600) / 60,
        secs % 60
    )
}

/// Truncate a string to `width` characters, adding an ellipsis when cut.
pub fn truncate(s: &str, width: usize) -> String {
    if width == 0 {
        return String::new();
    }
    let count = s.chars().count();
    if count <= width {
        return s.to_string();
    }
    if width == 1 {
        return "…".to_string();
    }
    let cut: String = s.chars().take(width - 1).collect();
    format!("{cut}…")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bytes_picks_binary_units() {
        assert_eq!(bytes(0), "0 B");
        assert_eq!(bytes(512), "512 B");
        assert_eq!(bytes(1024), "1.00 KiB");
        assert_eq!(bytes(1536), "1.50 KiB");
        assert_eq!(bytes(1024 * 1024 * 1024 * 3 / 2), "1.50 GiB");
        assert_eq!(bytes(u64::MAX), "16384.00 PiB");
    }

    #[test]
    fn bytes_caps_at_pib() {
        assert!(bytes(u64::MAX).ends_with("PiB"));
    }

    #[test]
    fn rate_formats_and_clamps() {
        assert_eq!(rate(1024.0), "1.00 KiB/s");
        assert_eq!(rate(-5.0), "0 B/s");
        assert_eq!(rate(0.0), "0 B/s");
    }

    #[test]
    fn percent_clamps() {
        assert_eq!(percent(12.34), "12.3%");
        assert_eq!(percent(-1.0), "0.0%");
        assert_eq!(percent(150.0), "100.0%");
    }

    #[test]
    fn clock_shows_local_time() {
        assert_eq!(clock(0, 3_600), "01:00:00");
        assert_eq!(clock(0, -19_800), "18:30:00");
        assert_eq!(clock(86_399, 0), "23:59:59");
        assert_eq!(clock(86_400, 0), "00:00:00");
        // A real epoch: 1_796_892_556 is 2026-12-10 08:49:16 UTC; plus the
        // 3_600 offset it must print 09:49:16. The old form compared the
        // expression with itself and could never fail.
        assert_eq!(clock(1_796_892_556, 3_600), "09:49:16");
    }

    #[test]
    fn mhz_switches_unit() {
        assert_eq!(mhz(800.0), "800 MHz");
        assert_eq!(mhz(2400.0), "2.40 GHz");
        assert_eq!(mhz(999.0), "999 MHz");
    }

    #[test]
    fn uptime_formats() {
        assert_eq!(uptime(0), "00:00:00");
        assert_eq!(uptime(3_600 + 120), "01:02:00");
        assert_eq!(uptime(86_400 + 3_600), "1d 01:00:00");
    }

    #[test]
    fn truncate_is_char_safe() {
        assert_eq!(truncate("hello", 10), "hello");
        assert_eq!(truncate("hello", 5), "hello");
        assert_eq!(truncate("hello", 3), "he…");
        assert_eq!(truncate("hello", 1), "…");
        assert_eq!(truncate("hello", 0), "");
        assert_eq!(truncate("héllo wörld", 4), "hél…");
    }
}
