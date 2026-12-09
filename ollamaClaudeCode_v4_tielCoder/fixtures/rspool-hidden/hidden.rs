// Hidden checks for rspool (round v7c). Not shown to the model. Each runs alone with a 20 s limit.
use rspool::{JobError, Pool, SubmitError};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc::channel;
use std::sync::{Arc, Barrier};
use std::thread;
use std::time::Duration;

/// Occupies the single worker of a 1-worker pool until the returned sender is used (or dropped).
fn block_worker(p: &Pool) -> (std::sync::mpsc::Sender<()>, rspool::Ticket<()>) {
    let (go_tx, go_rx) = channel::<()>();
    let (started_tx, started_rx) = channel::<()>();
    let t = p.submit(move || {
        started_tx.send(()).unwrap();
        let _ = go_rx.recv();
    }).unwrap();
    started_rx.recv().unwrap();
    (go_tx, t)
}

#[test]
fn h01_jobs_run_in_parallel() {
    let p = Pool::new(4, 8);
    let b = Arc::new(Barrier::new(4));
    let t: Vec<_> = (0..4).map(|_| { let b = b.clone(); p.submit(move || { b.wait(); 1 }).unwrap() }).collect();
    assert_eq!(t.into_iter().map(|t| t.wait().unwrap()).sum::<i32>(), 4);
}
#[test]
fn h02_worker_survives_panic() {
    let p = Pool::new(1, 4);
    assert_eq!(p.submit(|| -> u8 { panic!("boom") }).unwrap().wait(), Err(JobError::Panicked));
    assert_eq!(p.submit(|| 5).unwrap().wait(), Ok(5));
}
#[test]
fn h03_many_panics_keep_all_workers() {
    let p = Pool::new(2, 32);
    let bad: Vec<_> = (0..10).map(|_| p.submit(|| -> u8 { panic!("x") }).unwrap()).collect();
    for t in bad { assert_eq!(t.wait(), Err(JobError::Panicked)); }
    let b = Arc::new(Barrier::new(2));
    let t: Vec<_> = (0..2).map(|_| { let b = b.clone(); p.submit(move || { b.wait(); 2 }).unwrap() }).collect();
    for t in t { assert_eq!(t.wait(), Ok(2)); }
}
#[test]
fn h04_drop_runs_waiting_jobs() {
    let n = Arc::new(AtomicUsize::new(0));
    {
        let p = Pool::new(1, 16);
        p.submit(|| thread::sleep(Duration::from_millis(100))).unwrap();
        for _ in 0..10 { let n = n.clone(); p.submit(move || { n.fetch_add(1, Ordering::SeqCst); }).unwrap(); }
    }
    assert_eq!(n.load(Ordering::SeqCst), 10);
}
#[test]
fn h05_drop_with_live_tickets() {
    let p = Pool::new(2, 4);
    let t: Vec<_> = (0..3).map(|i| p.submit(move || { thread::sleep(Duration::from_millis(30)); i }).unwrap()).collect();
    drop(p);
    assert_eq!(t.into_iter().map(|t| t.wait().unwrap()).collect::<Vec<_>>(), vec![0, 1, 2]);
}
#[test]
fn h06_try_submit_full_gives_job_back() {
    let p = Pool::new(1, 1);
    let (go, _t) = block_worker(&p);
    let _q = p.try_submit(|| 1).unwrap();
    match p.try_submit(|| 42) {
        Err(SubmitError::Full(f)) => assert_eq!(f(), 42),
        other => panic!("expected Full, got {:?}", other.map(|_| ())),
    }
    go.send(()).unwrap();
}
#[test]
fn h07_submit_blocks_while_full() {
    let p = Arc::new(Pool::new(1, 1));
    let (go, _t) = block_worker(&p);
    let _q = p.submit(|| 1).unwrap();
    let done = Arc::new(AtomicBool::new(false));
    let (p2, d2) = (p.clone(), done.clone());
    let h = thread::spawn(move || { let t = p2.submit(|| 9).unwrap(); d2.store(true, Ordering::SeqCst); t.wait() });
    thread::sleep(Duration::from_millis(150));
    assert!(!done.load(Ordering::SeqCst), "submit returned although the queue was full");
    go.send(()).unwrap();
    assert_eq!(h.join().unwrap(), Ok(9));
}
#[test]
fn h08_shutdown_now_cancels_waiting() {
    let p = Pool::new(1, 8);
    let (go, running) = block_worker(&p);
    let q: Vec<_> = (0..3).map(|i| p.submit(move || i).unwrap()).collect();
    thread::spawn(move || { thread::sleep(Duration::from_millis(100)); let _ = go.send(()); });
    p.shutdown_now();
    assert_eq!(running.wait(), Ok(()));
    for t in q { assert_eq!(t.wait(), Err(JobError::Cancelled)); }
}
#[test]
fn h09_submit_after_shutdown_now() {
    let p = Pool::new(2, 2);
    p.shutdown_now();
    match p.submit(|| 3) {
        Err(SubmitError::ShutDown(f)) => assert_eq!(f(), 3),
        other => panic!("expected ShutDown, got {:?}", other.map(|_| ())),
    }
    assert!(matches!(p.try_submit(|| 4), Err(SubmitError::ShutDown(_))));
}
#[test]
fn h10_shutdown_now_waits_for_running_job() {
    let p = Pool::new(1, 2);
    let flag = Arc::new(AtomicBool::new(false));
    let f2 = flag.clone();
    let (st_tx, st_rx) = channel();
    p.submit(move || { st_tx.send(()).unwrap(); thread::sleep(Duration::from_millis(200)); f2.store(true, Ordering::SeqCst); }).unwrap();
    st_rx.recv().unwrap();
    p.shutdown_now();
    assert!(flag.load(Ordering::SeqCst), "shutdown_now returned before the running job ended");
}
#[test]
fn h11_queued_counts_waiting_only() {
    let p = Pool::new(1, 8);
    let (go, _t) = block_worker(&p);
    let q: Vec<_> = (0..3).map(|i| p.submit(move || i).unwrap()).collect();
    assert_eq!(p.queued(), 3);
    go.send(()).unwrap();
    for t in q { t.wait().unwrap(); }
    assert_eq!(p.queued(), 0);
}
#[test]
fn h12_small_queue_many_jobs_many_threads() {
    let p = Arc::new(Pool::new(4, 2));
    let hs: Vec<_> = (0..4u64).map(|k| { let p = p.clone(); thread::spawn(move || {
        let t: Vec<_> = (0..50u64).map(|i| p.submit(move || k * 1000 + i).unwrap()).collect();
        t.into_iter().map(|t| t.wait().unwrap()).sum::<u64>()
    }) }).collect();
    let total: u64 = hs.into_iter().map(|h| h.join().unwrap()).sum();
    assert_eq!(total, 4 * 1225 + 50 * 6000);
}
#[test]
fn h13_drop_after_shutdown_now() {
    let p = Pool::new(3, 2);
    p.submit(|| ()).unwrap().wait().unwrap();
    p.shutdown_now();
    drop(p);
}
#[test]
fn h14_generic_results_and_send_sync() {
    fn assert_send_sync<T: Send + Sync>() {}
    assert_send_sync::<Pool>();
    let p = Pool::new(2, 4);
    let a = p.submit(|| String::from("abc")).unwrap();
    let b = p.submit(|| vec![1u8, 2, 3]).unwrap();
    assert_eq!(a.wait().unwrap(), "abc");
    assert_eq!(b.wait().unwrap(), vec![1, 2, 3]);
}
