// A scripted Source: tests and demos feed it samples, and it records kills.
// Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

use std::collections::VecDeque;

use super::{ProcSample, Sample, Source};

/// A Source that hands out a fixed script of samples, then repeats the last.
#[derive(Debug, Default)]
pub struct FakeSource {
    script: VecDeque<Sample>,
    current: Sample,
    kills: Vec<u32>,
}

impl FakeSource {
    /// A source with this script; the last sample repeats forever.
    pub fn new(script: Vec<Sample>) -> FakeSource {
        let mut fake = FakeSource::default();
        fake.script.extend(script);
        fake.current = fake.script.back().cloned().unwrap_or_default();
        fake
    }

    /// The pids that were killed through this source, in order.
    pub fn kills(&self) -> &[u32] {
        &self.kills
    }
}

impl Source for FakeSource {
    fn sample(&mut self) -> Sample {
        self.script
            .pop_front()
            .unwrap_or_else(|| self.current.clone())
    }

    fn kill(&mut self, pid: u32) -> bool {
        self.kills.push(pid);
        true
    }
}

/// A small process row, for tests and demos.
pub fn proc_row(pid: u32, name: &str, cpu: f32, mem: u64) -> ProcSample {
    ProcSample {
        pid,
        name: name.into(),
        cpu,
        mem,
        vmem: mem * 2,
        ppid: None,
        user: Some("test".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn script_runs_out_then_repeats() {
        let a = Sample::default();
        let mut b = Sample::default();
        b.cpu.proc_count = 2;
        let mut fake = FakeSource::new(vec![a, b]);
        assert_eq!(fake.sample().cpu.proc_count, 0);
        assert_eq!(fake.sample().cpu.proc_count, 2);
        assert_eq!(fake.sample().cpu.proc_count, 2);
        assert!(fake.kills().is_empty());
        assert!(fake.kill(7));
        assert_eq!(fake.kills(), &[7]);
    }

    #[test]
    fn empty_script_starts_empty() {
        let mut fake = FakeSource::new(vec![]);
        assert_eq!(fake.sample().cpu.proc_count, 0);
        assert!(fake.kills().is_empty());
    }

    #[test]
    fn proc_row_doubles_mem_into_vmem() {
        let row = proc_row(1, "x", 2.0, 8);
        assert_eq!(row.vmem, 16);
        assert_eq!(row.cpu, 2.0);
        assert_eq!(row.user.as_deref(), Some("test"));
    }
}
