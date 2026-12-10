// Readers and pure parsers for /proc and /sys. Parsers take text, so tests
// give them fixtures; readers take a path, so tests give them temp files.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

use std::path::Path;

use super::{GpuSample, Sample};

pub const MEMINFO: &str = "/proc/meminfo";
pub const CPUINFO: &str = "/proc/cpuinfo";
pub const DISKSTATS: &str = "/proc/diskstats";
pub const THERMAL: &str = "/sys/class/thermal";
pub const DRM: &str = "/sys/class/drm";
pub const BATTERY: &str = "/sys/class/power_supply";

/// Read a file to a string; None when it is missing or unreadable.
pub fn read_text(path: &Path) -> Option<String> {
    std::fs::read_to_string(path).ok()
}

/// Buffers and cached bytes from /proc/meminfo text, in bytes.
/// Missing fields give 0.
pub fn meminfo_buffers_cached(text: &str) -> (u64, u64) {
    let mut buffers = 0;
    let mut cached = 0;
    for line in text.lines() {
        let Some((key, rest)) = line.split_once(':') else {
            continue;
        };
        let value = rest
            .split_whitespace()
            .next()
            .and_then(|v| v.parse::<u64>().ok());
        let Some(value) = value else { continue };
        match key.trim() {
            "Buffers" => buffers = value * 1024,
            "Cached" => cached = value * 1024,
            _ => {}
        }
    }
    (buffers, cached)
}

/// The average "cpu MHz" value from /proc/cpuinfo text. None when absent.
pub fn cpuinfo_mhz_avg(text: &str) -> Option<f64> {
    let mut sum = 0.0;
    let mut count = 0;
    for line in text.lines() {
        let Some((key, rest)) = line.split_once(':') else {
            continue;
        };
        if key.trim() != "cpu MHz" {
            continue;
        }
        if let Ok(value) = rest.trim().parse::<f64>() {
            sum += value;
            count += 1;
        }
    }
    (count > 0).then_some(sum / count as f64)
}

/// A temperature in milli degrees Celsius, as "45000". None when not a number.
pub fn parse_temp_milli(text: &str) -> Option<f32> {
    text.trim().parse::<f32>().ok().map(|milli| milli / 1000.0)
}

/// The highest thermal zone temperature in degrees Celsius under `base`
/// (a /sys/class/thermal-like directory). None when no zone is readable.
pub fn thermal_max_c(base: &Path) -> Option<f32> {
    let mut best: Option<f32> = None;
    let Ok(entries) = std::fs::read_dir(base) else {
        return None;
    };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(name) = name.to_str() else { continue };
        if !name.starts_with("thermal_zone") {
            continue;
        }
        let path = entry.path().join("temp");
        let Some(text) = read_text(&path) else {
            continue;
        };
        let Some(temp) = parse_temp_milli(&text) else {
            continue;
        };
        best = Some(best.map_or(temp, |current: f32| current.max(temp)));
    }
    best
}

/// (device name, read bytes, write bytes) from /proc/diskstats text.
/// Sectors are 512 bytes. Lines with too few fields are skipped.
pub fn diskstats(text: &str) -> Vec<(String, u64, u64)> {
    let mut out = Vec::new();
    for line in text.lines() {
        let fields: Vec<&str> = line.split_whitespace().collect();
        // 0 major, 1 minor, 2 name, 5 sectors read, 9 sectors written.
        if fields.len() < 10 {
            continue;
        }
        let read = fields[5].parse::<u64>().unwrap_or(0) * 512;
        let write = fields[9].parse::<u64>().unwrap_or(0) * 512;
        out.push((fields[2].to_string(), read, write));
    }
    out
}

/// Attach cumulative read/write bytes from diskstats to the sample's disks,
/// matched by device name.
pub fn attach_disk_io(sample: &mut Sample, stats: &[(String, u64, u64)]) {
    for disk in &mut sample.disks {
        if let Some((_, read, write)) = stats.iter().find(|(name, _, _)| *name == disk.name) {
            disk.read = *read;
            disk.write = *write;
        }
    }
}

/// GpuSamples from nvidia-smi CSV output: name, utilization %, memory used
/// MiB, memory total MiB. Unparseable lines are skipped.
pub fn nvidia_smi_csv(text: &str) -> Vec<GpuSample> {
    text.lines()
        .filter_map(|line| {
            let fields: Vec<&str> = line.split(',').map(str::trim).collect();
            if fields.len() < 4 {
                return None;
            }
            let util = fields[1].parse::<f32>().ok();
            let used = fields[2].parse::<u64>().ok().map(|mib| mib * 1024 * 1024);
            let total = fields[3].parse::<u64>().ok().map(|mib| mib * 1024 * 1024);
            Some(GpuSample {
                name: fields[0].to_string(),
                util,
                mem_used: used,
                mem_total: total,
            })
        })
        .collect()
}

/// GpuSamples from amdgpu sysfs: each `base/cardN/device` directory with a
/// gpu_busy_percent file is one GPU. Memory files are optional.
pub fn amdgpu_samples(base: &Path) -> Vec<GpuSample> {
    let mut out = Vec::new();
    let Ok(cards) = std::fs::read_dir(base) else {
        return out;
    };
    for card in cards.flatten() {
        let name = card.file_name();
        let Some(name) = name.to_str() else { continue };
        if !name.starts_with("card") {
            continue;
        }
        let device = card.path().join("device");
        let util =
            read_text(&device.join("gpu_busy_percent")).and_then(|t| t.trim().parse::<f32>().ok());
        let used = read_text(&device.join("mem_info_vram_used"))
            .and_then(|t| t.trim().parse::<u64>().ok());
        let total = read_text(&device.join("mem_info_vram_total"))
            .and_then(|t| t.trim().parse::<u64>().ok());
        if util.is_none() && used.is_none() && total.is_none() {
            continue;
        }
        out.push(GpuSample {
            name: format!("amdgpu {name}"),
            util,
            mem_used: used,
            mem_total: total,
        });
    }
    out
}

/// Battery charge in percent from the first BAT* supply, when present.
/// Values above 100 clamp to 100; an unreadable supply gives None.
pub fn battery_pct(base: &Path) -> Option<u8> {
    let entries = std::fs::read_dir(base).ok()?;
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if !name.starts_with("BAT") {
            continue;
        }
        let text = read_text(&entry.path().join("capacity"));
        if let Some(value) = text.and_then(|t| t.trim().parse::<u8>().ok()) {
            return Some(value.min(100));
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_dirs_give_nothing() {
        let base = std::path::Path::new("/nonexistent-rstop-dir");
        assert!(thermal_max_c(base).is_none());
        assert!(amdgpu_samples(base).is_empty());
    }

    #[test]
    fn meminfo_reads_buffers_and_cached() {
        let text = "MemTotal:       16384000 kB\nBuffers:         1234 kB\nCached:          5678 kB\nSwapCached:          0 kB\n";
        assert_eq!(meminfo_buffers_cached(text), (1234 * 1024, 5678 * 1024));
        assert_eq!(meminfo_buffers_cached(""), (0, 0));
        assert_eq!(meminfo_buffers_cached("nocolon\n"), (0, 0));
        assert_eq!(meminfo_buffers_cached("Buffers: notanumber kB\n"), (0, 0));
    }

    #[test]
    fn cpuinfo_averages_mhz() {
        let text = "processor\t: 0\ncpu MHz\t\t: 2400.0\ncpu MHz\t\t: 1200.0\nbogus\n";
        assert_eq!(cpuinfo_mhz_avg(text), Some(1800.0));
        assert_eq!(cpuinfo_mhz_avg("nothing here"), None);
    }

    #[test]
    fn temp_parses_milli() {
        assert_eq!(parse_temp_milli("45000\n"), Some(45.0));
        assert_eq!(parse_temp_milli("x"), None);
    }

    #[test]
    fn thermal_max_scans_zones() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(thermal_max_c(dir.path()), None);
        let zone = dir.path().join("thermal_zone0");
        std::fs::create_dir(&zone).unwrap();
        std::fs::write(zone.join("temp"), "45000").unwrap();
        let zone2 = dir.path().join("thermal_zone1");
        std::fs::create_dir(&zone2).unwrap();
        std::fs::write(zone2.join("temp"), "61000").unwrap();
        std::fs::write(dir.path().join("not_a_zone"), "1").unwrap();
        // A zone without a readable temp file is skipped, not fatal.
        std::fs::create_dir(dir.path().join("thermal_zone2")).unwrap();
        assert_eq!(thermal_max_c(dir.path()), Some(61.0));
        // A zone with a bad value is skipped too.
        std::fs::write(dir.path().join("thermal_zone2").join("temp"), "hot").unwrap();
        assert_eq!(thermal_max_c(dir.path()), Some(61.0));
    }

    #[test]
    fn diskstats_parses_fields() {
        let line = " 259       0 nvme0n1 12345 0 987654 4321 54321 0 654321 999 0 0 0 0 0 0 3 0\n";
        let short = " 259       0 nvme0n1 1 2 3\n";
        let stats = diskstats(&format!("{line}{short}"));
        assert_eq!(
            stats,
            vec![("nvme0n1".to_string(), 987654 * 512, 654321 * 512)]
        );
        assert!(diskstats("").is_empty());
    }

    #[test]
    fn attach_disk_io_matches_by_name() {
        let mut sample = Sample::default();
        sample.disks.push(super::super::DiskSample {
            name: "nvme0n1".into(),
            mount: "/".into(),
            total: 1,
            available: 0,
            read: 0,
            write: 0,
        });
        attach_disk_io(
            &mut sample,
            &[("other".to_string(), 1, 2), ("nvme0n1".to_string(), 3, 4)],
        );
        assert_eq!(sample.disks[0].read, 3);
        assert_eq!(sample.disks[0].write, 4);
    }

    #[test]
    fn nvidia_csv_parses_rows() {
        let text = "NVIDIA A2000, 12, 1024, 20480\nbroken line\nNVIDIA RTX, 0, 0, 8192\n";
        let gpus = nvidia_smi_csv(text);
        assert_eq!(gpus.len(), 2);
        assert_eq!(gpus[0].name, "NVIDIA A2000");
        assert_eq!(gpus[0].util, Some(12.0));
        assert_eq!(gpus[0].mem_used, Some(1024 * 1024 * 1024));
        assert_eq!(gpus[1].mem_total, Some(8192 * 1024 * 1024));
        assert!(nvidia_smi_csv("").is_empty());
    }

    #[test]
    fn parsers_skip_garbage() {
        assert_eq!(cpuinfo_mhz_avg("cpu MHz\t\t: abc\n"), None);
        // Bad numbers become None fields, but the row survives: the name helps.
        let gpus = nvidia_smi_csv("X, abc, def, ghi\n");
        assert_eq!(gpus.len(), 1);
        assert_eq!(gpus[0].util, None);
        assert!(nvidia_smi_csv("only, three, fields\n").is_empty());
        assert!(nvidia_smi_csv("\n\n").is_empty());
        assert_eq!(
            meminfo_buffers_cached("Buffers:  kB\nCached: 2 kB\n"),
            (0, 2048)
        );
        let stats = diskstats(" 1 2 dev 0 0 x 0 0 0 y 0 0 0 0 0 0 0 0 0\n");
        assert_eq!(stats, vec![("dev".to_string(), 0, 0)]);
    }

    #[test]
    fn amdgpu_skips_unreadable_files() {
        let dir = tempfile::tempdir().unwrap();
        let device = dir.path().join("card0").join("device");
        std::fs::create_dir_all(&device).unwrap();
        std::fs::write(device.join("gpu_busy_percent"), "not a number").unwrap();
        assert!(amdgpu_samples(dir.path()).is_empty());
        // A "card" that is a plain file, and a card without a device dir.
        std::fs::write(dir.path().join("card1"), "x").unwrap();
        std::fs::create_dir(dir.path().join("card2")).unwrap();
        assert!(amdgpu_samples(dir.path()).is_empty());
    }

    #[test]
    fn amdgpu_reads_sysfs_dir() {
        let dir = tempfile::tempdir().unwrap();
        assert!(amdgpu_samples(dir.path()).is_empty());
        let device = dir.path().join("card0").join("device");
        std::fs::create_dir_all(&device).unwrap();
        std::fs::write(device.join("gpu_busy_percent"), "42").unwrap();
        std::fs::write(device.join("mem_info_vram_used"), "1000").unwrap();
        std::fs::write(device.join("mem_info_vram_total"), "2000").unwrap();
        std::fs::create_dir(dir.path().join("card1")).unwrap(); // empty: skipped
        let gpus = amdgpu_samples(dir.path());
        assert_eq!(gpus.len(), 1);
        assert_eq!(gpus[0].name, "amdgpu card0");
        assert_eq!(gpus[0].util, Some(42.0));
        assert_eq!(gpus[0].mem_used, Some(1000));
        assert_eq!(gpus[0].mem_total, Some(2000));
    }

    #[test]
    fn battery_reads_the_first_bat_supply() {
        let dir = tempfile::tempdir().unwrap();
        assert!(battery_pct(dir.path()).is_none());
        std::fs::create_dir(dir.path().join("BAT0")).unwrap();
        std::fs::write(dir.path().join("BAT0").join("capacity"), "87\n").unwrap();
        assert_eq!(battery_pct(dir.path()), Some(87));
        // A non-battery supply is skipped; a broken value clamps.
        std::fs::create_dir(dir.path().join("usb0")).unwrap();
        std::fs::write(dir.path().join("BAT0").join("capacity"), "250").unwrap();
        assert_eq!(battery_pct(dir.path()), Some(100));
        std::fs::write(dir.path().join("BAT0").join("capacity"), "junk").unwrap();
        assert!(battery_pct(dir.path()).is_none());
    }

    #[test]
    fn diskstats_skips_lines_with_too_few_fields() {
        // Fields: 0 major, 1 minor, 2 name, 5 read, 9 write.
        let boundary = " 0 0 sda 1 2 6 4 5 6 7\n";
        assert_eq!(diskstats(boundary), vec![("sda".into(), 6 * 512, 7 * 512)]);
        let short = " 0 0 sda 1 2 6 4 5 6\n";
        assert!(diskstats(short).is_empty());
        let empty = "";
        assert!(diskstats(empty).is_empty());
    }

    #[test]
    fn amdgpu_keeps_a_partially_readable_card() {
        let dir = tempfile::tempdir().unwrap();
        let device = dir.path().join("card0").join("device");
        std::fs::create_dir_all(&device).unwrap();
        std::fs::write(device.join("gpu_busy_percent"), "42").unwrap();
        // Only the busy file exists: the card stays, the memory stays None.
        let gpus = amdgpu_samples(dir.path());
        assert_eq!(gpus.len(), 1);
        assert_eq!(gpus[0].util, Some(42.0));
        assert_eq!(gpus[0].mem_used, None);
        assert_eq!(gpus[0].mem_total, None);
    }
}
