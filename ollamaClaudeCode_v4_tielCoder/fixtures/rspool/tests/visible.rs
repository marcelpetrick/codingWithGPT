// Visible tests for rspool. Run: cargo test
use rspool::{JobError, Pool};

#[test]
fn runs_a_job() {
    let p = Pool::new(2, 4);
    assert_eq!(p.submit(|| 1 + 1).unwrap().wait(), Ok(2));
}

#[test]
fn runs_many_jobs() {
    let p = Pool::new(2, 32);
    let t: Vec<_> = (0..20u64).map(|i| p.submit(move || i * i).unwrap()).collect();
    assert_eq!(t.into_iter().map(|t| t.wait().unwrap()).sum::<u64>(), 2470);
}

#[test]
fn try_submit_with_room() {
    let p = Pool::new(1, 4);
    assert_eq!(p.try_submit(|| 7).unwrap().wait(), Ok(7));
}

#[test]
fn panicking_job_reports_panicked() {
    let p = Pool::new(1, 4);
    assert_eq!(p.submit(|| -> u8 { panic!("boom") }).unwrap().wait(), Err(JobError::Panicked));
}
