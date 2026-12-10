// System data: one Sample per refresh, behind the Source trait.
// The real source reads the live system; the fake source serves a script.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

pub mod fake;
pub mod procfs;

pub use fake::FakeSource;

use std::path::Path;

/// CPU totals and per-core usage for one refresh.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct CpuSample {
    pub total: f32,
    pub per_core: Vec<f32>,
    pub freq_mhz: Option<f64>,
    pub temp_c: Option<f32>,
    /// Load average: one, five, fifteen minutes.
    pub load: Option<[f64; 3]>,
    pub proc_count: usize,
}

/// Memory totals for one refresh.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct MemSample {
    pub total: u64,
    pub used: u64,
    pub available: u64,
    pub swap_total: u64,
    pub swap_used: u64,
    pub buffers: u64,
    pub cached: u64,
}

/// Cumulative byte counters of one network interface.
#[derive(Debug, Clone, PartialEq)]
pub struct NetIface {
    pub name: String,
    pub rx: u64,
    pub tx: u64,
}

/// Space and cumulative IO counters of one mounted disk.
#[derive(Debug, Clone, PartialEq)]
pub struct DiskSample {
    pub name: String,
    pub mount: String,
    pub total: u64,
    pub available: u64,
    pub read: u64,
    pub write: u64,
}

/// Usage of one GPU. Unknown values stay None.
#[derive(Debug, Clone, PartialEq)]
pub struct GpuSample {
    pub name: String,
    pub util: Option<f32>,
    pub mem_used: Option<u64>,
    pub mem_total: Option<u64>,
}

/// One process row.
#[derive(Debug, Clone, PartialEq)]
pub struct ProcSample {
    pub pid: u32,
    pub name: String,
    /// CPU percent since the last refresh.
    pub cpu: f32,
    pub mem: u64,
    pub vmem: u64,
    pub ppid: Option<u32>,
    pub user: Option<String>,
}

/// Everything the UI shows, from one refresh.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Sample {
    pub cpu: CpuSample,
    pub mem: MemSample,
    pub net: Vec<NetIface>,
    pub disks: Vec<DiskSample>,
    pub gpus: Vec<GpuSample>,
    pub procs: Vec<ProcSample>,
    pub uptime_secs: u64,
    /// Battery charge in percent, when a battery is present.
    pub battery_pct: Option<u8>,
}

/// Where system data comes from. Implementations never fail: missing data
/// becomes an empty field, because a monitor must keep running.
pub trait Source {
    /// One refresh of all sections.
    fn sample(&mut self) -> Sample;
    /// Kill a process by pid; true when the signal went out.
    fn kill(&mut self, pid: u32) -> bool;
}

/// Runs an external command and keeps its stdout. Tests swap in a fake.
pub trait CommandRunner {
    fn run(&self, program: &str, args: &[&str]) -> Option<String>;
}

/// The real command runner: std::process::Command.
#[derive(Debug, Default, Clone, Copy)]
pub struct RealCommandRunner;

impl CommandRunner for RealCommandRunner {
    fn run(&self, program: &str, args: &[&str]) -> Option<String> {
        let output = std::process::Command::new(program)
            .args(args)
            .output()
            .ok()?;
        output
            .status
            .success()
            .then(|| String::from_utf8_lossy(&output.stdout).into_owned())
    }
}

/// A source that always returns the same sample, for demos and tests.
#[derive(Debug, Default)]
pub struct FixedSource {
    sample: Sample,
}

impl FixedSource {
    pub fn new(sample: Sample) -> FixedSource {
        FixedSource { sample }
    }
}

impl Source for FixedSource {
    fn sample(&mut self) -> Sample {
        self.sample.clone()
    }
    fn kill(&mut self, _pid: u32) -> bool {
        false
    }
}

/// The live source: sysinfo plus /proc and /sys readers.
pub struct RealSource {
    sys: sysinfo::System,
    networks: Option<sysinfo::Networks>,
    disks: Option<sysinfo::Disks>,
    components: Option<sysinfo::Components>,
    users: Option<sysinfo::Users>,
    gpus: Option<sysinfo::Gpus>,
    runner: Box<dyn CommandRunner>,
}

impl RealSource {
    /// Build the live source. Units that cannot start stay None; the sample
    /// then shows empty sections instead of failing.
    pub fn new() -> anyhow::Result<RealSource> {
        Ok(RealSource {
            sys: sysinfo::System::new_all()?,
            networks: sysinfo::Networks::new().ok(),
            disks: sysinfo::Disks::new_with_refreshed_list().ok(),
            components: sysinfo::Components::new_with_refreshed_list().ok(),
            users: sysinfo::Users::new_with_refreshed_list().ok(),
            gpus: sysinfo::Gpus::new_with_refreshed_list().ok(),
            runner: Box::new(RealCommandRunner),
        })
    }

    /// The hottest temperature reading, from sensors or thermal zones.
    fn temp(&self) -> Option<f32> {
        let from_sensors = self.components.as_ref().and_then(|c| {
            c.iter()
                .filter_map(|x| x.temperature())
                .max_by(|a, b| a.total_cmp(b))
        });
        from_sensors.or_else(|| procfs::thermal_max_c(Path::new(procfs::THERMAL)))
    }

    /// GPU samples: sysinfo first, then nvidia-smi, then amdgpu sysfs.
    fn gpu_samples(&self) -> Vec<GpuSample> {
        if let Some(gpus) = &self.gpus {
            let list: Vec<GpuSample> = gpus
                .iter()
                .map(|gpu| GpuSample {
                    name: gpu
                        .model()
                        .map(str::to_string)
                        .unwrap_or_else(|| "gpu".into()),
                    util: gpu.usage(),
                    mem_used: gpu.used_memory(),
                    mem_total: gpu.total_memory(),
                })
                .collect();
            if !list.is_empty() {
                return list;
            }
        }
        let Some(text) = self.runner.run(
            "nvidia-smi",
            &[
                "--query-gpu=name,utilization.gpu,memory.used,memory.total",
                "--format=csv,noheader,nounits",
            ],
        ) else {
            return procfs::amdgpu_samples(Path::new(procfs::DRM));
        };
        let list = procfs::nvidia_smi_csv(&text);
        if !list.is_empty() {
            return list;
        }
        procfs::amdgpu_samples(Path::new(procfs::DRM))
    }
}

impl Source for RealSource {
    fn sample(&mut self) -> Sample {
        self.sys.refresh_all();
        if let Some(networks) = &mut self.networks {
            networks.refresh(false);
        }
        if let Some(disks) = &mut self.disks {
            disks.refresh(false);
        }
        let (buffers, cached) = procfs::read_text(Path::new(procfs::MEMINFO))
            .map(|text| procfs::meminfo_buffers_cached(&text))
            .unwrap_or((0, 0));
        let stats = procfs::read_text(Path::new(procfs::DISKSTATS))
            .map(|text| procfs::diskstats(&text))
            .unwrap_or_default();
        let mut sample = Sample {
            cpu: CpuSample {
                total: self.sys.global_cpu_usage(),
                per_core: self.sys.cpus().iter().map(|c| c.usage()).collect(),
                freq_mhz: procfs::read_text(Path::new(procfs::CPUINFO))
                    .and_then(|text| procfs::cpuinfo_mhz_avg(&text)),
                temp_c: self.temp(),
                load: sysinfo::System::load_average()
                    .ok()
                    .map(|load| [load.one, load.five, load.fifteen]),
                proc_count: self.sys.processes().len(),
            },
            mem: MemSample {
                total: self.sys.total_memory(),
                used: self.sys.used_memory(),
                available: self.sys.available_memory(),
                swap_total: self.sys.total_swap(),
                swap_used: self.sys.used_swap(),
                buffers,
                cached,
            },
            net: self.net_rows(),
            disks: self.disk_rows(),
            gpus: self.gpu_samples(),
            procs: self.proc_rows(),
            uptime_secs: sysinfo::System::uptime().unwrap_or(0),
            battery_pct: procfs::battery_pct(Path::new(procfs::BATTERY)),
        };
        procfs::attach_disk_io(&mut sample, &stats);
        sample
    }

    fn kill(&mut self, pid: u32) -> bool {
        if !killable(pid, std::process::id()) {
            return false;
        }
        self.sys
            .process(sysinfo::Pid::from_u32(pid))
            .is_some_and(|process| process.kill())
    }
}

/// True when rstop may signal this pid: never init (1) and never ourselves.
pub fn killable(pid: u32, self_pid: u32) -> bool {
    pid != 1 && pid != self_pid
}

/// Seconds between local time and UTC, from `date +%z`. One call at startup.
/// The zone database layout varies between distributions, so the system
/// command is the one reader that is always right. Missing or broken output
/// gives 0: the clock then shows UTC, which is still a clock.
pub fn local_offset_secs() -> i64 {
    RealCommandRunner
        .run("date", &["+%z"])
        .as_deref()
        .map(parse_tz_offset)
        .unwrap_or(0)
}

/// Parse a `date +%z` zone offset like "+0100", "-0530" or "+01:00".
/// Anything else gives 0.
pub fn parse_tz_offset(text: &str) -> i64 {
    let text = text.trim();
    let (sign, digits) = match text.as_bytes().first() {
        Some(b'+') => (1, &text[1..]),
        Some(b'-') => (-1, &text[1..]),
        _ => return 0,
    };
    let digits: String = digits.chars().filter(|c| *c != ':').collect();
    if digits.len() != 4 || !digits.chars().all(|c| c.is_ascii_digit()) {
        return 0;
    }
    let hours: i64 = digits[..2].parse().unwrap_or(0);
    let minutes: i64 = digits[2..].parse().unwrap_or(0);
    sign * (hours * 3600 + minutes * 60)
}

impl RealSource {
    /// Cumulative byte counters of every interface.
    fn net_rows(&self) -> Vec<NetIface> {
        self.networks
            .as_ref()
            .map(|networks| {
                networks
                    .iter()
                    .map(|(name, data)| NetIface {
                        name: name.to_string_lossy().into_owned(),
                        rx: data.received(),
                        tx: data.transmitted(),
                    })
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Space of every mount; IO counters attach later from diskstats.
    fn disk_rows(&self) -> Vec<DiskSample> {
        self.disks
            .as_ref()
            .map(|disks| {
                disks
                    .iter()
                    .map(|disk| DiskSample {
                        name: disk.name().to_string_lossy().into_owned(),
                        mount: disk.mount_point().display().to_string(),
                        total: disk.total_space(),
                        available: disk.available_space(),
                        read: 0,
                        write: 0,
                    })
                    .collect()
            })
            .unwrap_or_default()
    }

    /// One row per process, with the owner name when known.
    fn proc_rows(&self) -> Vec<ProcSample> {
        self.sys
            .processes()
            .values()
            .map(|process| ProcSample {
                pid: process.pid().as_u32(),
                name: process.name().to_string_lossy().into_owned(),
                cpu: process.cpu_usage(),
                mem: process.memory(),
                vmem: process.virtual_memory(),
                ppid: process.parent().map(sysinfo::Pid::as_u32),
                user: process
                    .user_id()
                    .and_then(|uid| {
                        self.users
                            .as_ref()
                            .and_then(|users| users.get_user_by_id(uid))
                    })
                    .map(|user| user.name().to_string()),
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn killable_guards_init_and_self() {
        assert!(!killable(1, 42));
        assert!(!killable(42, 42));
        assert!(killable(42, 43));
    }

    #[test]
    fn fixed_source_repeats() {
        let mut sample = Sample::default();
        sample.cpu.proc_count = 3;
        let mut source = FixedSource::new(sample.clone());
        assert_eq!(source.sample(), sample);
        assert_eq!(source.sample(), sample);
        assert!(!source.kill(1));
    }

    #[test]
    fn real_source_samples_this_machine() {
        let Ok(mut source) = RealSource::new() else {
            return; // no /proc: skip quietly
        };
        let sample = source.sample();
        // The test box always has itself as a process.
        assert!(!sample.procs.is_empty());
        assert!(sample.mem.total >= sample.mem.used || sample.mem.total == 0);
        let second = source.sample();
        assert!(second.cpu.proc_count >= 1);
    }

    #[derive(Clone)]
    struct FixedCmd(Option<String>);

    impl CommandRunner for FixedCmd {
        fn run(&self, _program: &str, _args: &[&str]) -> Option<String> {
            self.0.clone()
        }
    }

    #[test]
    fn kill_unknown_pid_is_false() {
        let Ok(mut source) = RealSource::new() else {
            return; // no /proc: skip quietly
        };
        assert!(!source.kill(u32::MAX));
        // The guard protects init and this process: no signal may go out.
        assert!(!source.kill(1));
        assert!(!source.kill(std::process::id()));
    }

    #[test]
    fn real_command_runner_runs_and_fails_clean() {
        let runner = RealCommandRunner;
        assert!(runner.run("/bin/echo", &["hi"]).is_some());
        assert!(runner.run("/nonexistent-rstop-binary", &[]).is_none());
    }

    #[test]
    fn attach_disk_io_without_match_keeps_zeros() {
        let mut sample = Sample::default();
        sample.disks.push(DiskSample {
            name: "sda".into(),
            mount: "/".into(),
            total: 1,
            available: 0,
            read: 0,
            write: 0,
        });
        procfs::attach_disk_io(&mut sample, &[("other".to_string(), 1, 2)]);
        assert_eq!(sample.disks[0].read, 0);
        assert_eq!(sample.disks[0].write, 0);
    }

    #[test]
    fn read_text_on_missing_file_is_none() {
        assert!(procfs::read_text(std::path::Path::new("/proc/rstop-does-not-exist")).is_none());
    }

    #[test]
    fn none_units_give_empty_sections() {
        // A source with every unit missing must degrade, not fail.
        let source = RealSource {
            sys: sysinfo::System::new_all().expect("system"),
            networks: None,
            disks: None,
            components: None,
            users: None,
            gpus: None,
            runner: Box::new(FixedCmd(None)),
        };
        let mut source = source;
        let sample = source.sample();
        assert!(sample.net.is_empty());
        assert!(sample.disks.is_empty());
        assert!(sample.gpus.is_empty());
        // Without the users unit, no row has an owner name.
        for proc in &sample.procs {
            assert!(proc.user.is_none());
        }
    }

    #[test]
    fn gpu_falls_back_to_the_command_runner() {
        // With no sysinfo GPU unit, the command runner is the source.
        let source = RealSource {
            sys: sysinfo::System::new_all().expect("system"),
            networks: None,
            disks: None,
            components: None,
            users: None,
            gpus: None,
            runner: Box::new(FixedCmd(Some("Test GPU, 10, 100, 200\n".into()))),
        };
        let mut source = source;
        let sample = source.sample();
        assert_eq!(sample.gpus.len(), 1);
        assert_eq!(sample.gpus[0].name, "Test GPU");
        assert_eq!(sample.gpus[0].util, Some(10.0));
        assert_eq!(sample.gpus[0].mem_used, Some(100 * 1024 * 1024));
    }

    #[test]
    fn gpu_falls_back_to_amdgpu_when_the_csv_is_unparseable() {
        // The runner returns garbage: the CSV parser keeps nothing, so the
        // amdgpu sysfs path must run and the sample must stay valid.
        let source = RealSource {
            sys: sysinfo::System::new_all().expect("system"),
            networks: None,
            disks: None,
            components: None,
            users: None,
            gpus: None,
            runner: Box::new(FixedCmd(Some("garbage".into()))),
        };
        let mut source = source;
        let sample = source.sample();
        for gpu in &sample.gpus {
            assert!(gpu.util.is_none() || (0.0..=100.0).contains(&gpu.util.unwrap()));
        }
    }

    #[test]
    fn gpu_samples_never_panic() {
        // Whatever the machine reports, the sample stays valid.
        let Ok(mut source) = RealSource::new() else {
            return;
        };
        let sample = source.sample();
        for gpu in &sample.gpus {
            assert!(gpu.util.is_none() || (0.0..=100.0).contains(&gpu.util.unwrap()));
        }
    }

    #[test]
    fn tz_offset_parses_and_rejects() {
        assert_eq!(parse_tz_offset("+0100"), 3600);
        assert_eq!(parse_tz_offset("-0530"), -19800);
        assert_eq!(parse_tz_offset("+01:00"), 3600);
        assert_eq!(parse_tz_offset("+0000"), 0);
        assert_eq!(parse_tz_offset("junk"), 0);
        assert_eq!(parse_tz_offset(""), 0);
        assert_eq!(parse_tz_offset("+01"), 0);
    }

    #[test]
    fn local_offset_is_a_real_timezone_offset() {
        // Any sane zone offset fits in +/-14 hours.
        assert!(local_offset_secs().abs() <= 50_400);
    }

    #[test]
    fn kill_signals_a_real_child_process() {
        // The guard must allow killing our own child and nothing else.
        let Ok(mut source) = RealSource::new() else {
            return; // no /proc: skip quietly
        };
        let Ok(mut child) = std::process::Command::new("/bin/sleep")
            .arg("30")
            .stdout(std::process::Stdio::null())
            .spawn()
        else {
            return; // no sleep: skip quietly
        };
        // Refresh so the live source sees the new child, then kill it for real.
        let _ = source.sample();
        let mut killed = false;
        for _ in 0..50 {
            if source.kill(child.id()) {
                killed = true;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        assert!(killed, "the child process must die");
        assert!(!child.wait().unwrap().success());
    }
}
